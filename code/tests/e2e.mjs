import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const frontend = fileURLToPath(new URL('../frontend/', import.meta.url));
const tempRoot = process.platform === 'win32' ? 'E:/Temp/CodexTemp' : path.join(os.tmpdir(), 'CodexTemp');
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
await mkdir(tempRoot, { recursive: true });
const taskDir = await mkdtemp(path.join(tempRoot, `${stamp}_browserbegainer-e2e_`));
const profile = path.join(taskDir, 'browser-profile');
const browserCandidates = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let browserPath;
for (const candidate of browserCandidates) {
  if (await access(candidate).then(() => true, () => false)) { browserPath = candidate; break; }
}
let child, cdp, server, assertions = 0, groups = 0;
const started = performance.now();
const consoleErrors = [], pageErrors = [], requests = [];
let phase = 'launch';
const check = (actual, expected, message) => { assert.deepEqual(actual, expected, message); assertions++; };

class CDP {
  constructor(socket) {
    this.socket = socket; this.serial = 0; this.pending = new Map(); this.listeners = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id); if (!pending) return;
        this.pending.delete(message.id); clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error))); else pending.resolve(message.result);
      } else for (const listener of this.listeners.get(message.method) || []) listener(message.params);
    });
    socket.addEventListener('close', () => {
      for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(new Error('CDP socket closed')); }
      this.pending.clear();
    });
  }
  on(event, listener) { const list = this.listeners.get(event) || []; list.push(listener); this.listeners.set(event, list); }
  send(method, params = {}) {
    const id = ++this.serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
      this.pending.set(id, { resolve, reject, timer }); this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(`Browser evaluation failed: ${result.exceptionDetails.exception?.description || result.exceptionDetails.text}\n${expression.slice(0, 500)}`);
    return result.result.value;
  }
  async wait(expression, message = expression, timeout = 10000) {
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) { if (await this.evaluate(expression)) return; await delay(40); }
    throw new Error(`Timed out: ${message}`);
  }
}
async function group(name, run) {
  phase = name; const t = performance.now(); await run(); groups++;
  console.log(`PASS ${groups}. ${name} (${(performance.now() - t).toFixed(1)} ms)`);
}
async function click(selector, trusted = false) {
  await cdp.wait(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return !!el && el.getClientRects().length > 0 && !el.disabled; })()`, `available control ${selector}`);
  if (trusted) {
    // Real activation gives nested dialogs separate native close-watcher groups for Esc.
    const point = await cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    return;
  }
  await cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || !el.getClientRects().length || el.disabled) throw new Error('Unavailable control: ' + ${JSON.stringify(selector)}); el.click(); })()`);
}
async function fill(selector, value) {
  await cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('Missing input'); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
}
async function textButton(key) {
  await cdp.evaluate(`(() => { const label = t(${JSON.stringify(key)}); const el = [...document.querySelectorAll('#pane button')].find(b => b.textContent.trim() === label); if (!el) throw new Error('Missing button: ' + label); el.click(); })()`);
}
async function checkSettingsNavigation() {
  check(await cdp.evaluate('document.querySelectorAll("#rail .rail__group").length'), 3, 'three navigation groups');
  check(await cdp.evaluate('[...document.querySelectorAll("#rail .rail__heading")].map(el => !!el.textContent.trim())'), [true, true, true], 'group headings have text');
  check(await cdp.evaluate('document.querySelectorAll("#rail .rail__badge").length'), 3, 'live count badges exist');
  for (const section of ['wallpaper', 'appearance', 'layout', 'search', 'shortcuts', 'interactions', 'data']) {
    await click(`#rail [data-sec="${section}"]`);
    check(await cdp.evaluate(`(() => { const section = document.querySelector('#pane > section[data-sec="${section}"]'); const head = section.querySelector('.pane__head'), sub = section.querySelector('.pane__sub'); return !section.hidden && !!head.querySelector('h2').textContent.trim() && !!sub.textContent.trim() && head.getBoundingClientRect().height > 0 && sub.getBoundingClientRect().height > 0 && document.querySelectorAll('#pane > section:not([hidden])').length === 1 && document.querySelector('#rail [data-sec="${section}"]').getAttribute('aria-current') === 'true'; })()`), true, `${section} heading, subtitle and active state render`);
  }
  const before = await cdp.evaluate('({ shortcuts: cfg().shortcuts.items, engines: cfg().engines, interactions: cfg().interactions })');
  const badgeValues = () => cdp.evaluate(`({ shortcuts: document.querySelector('#nav-badge-shortcuts').textContent, search: document.querySelector('#nav-badge-search').textContent, unknown: document.querySelector('#nav-badge-interactions').textContent, unknownHidden: document.querySelector('#nav-badge-interactions').hidden })`);
  const unknown = await cdp.evaluate('detectInteractionConflicts(cfg().interactions).unknown.length');
  check(await badgeValues(), { shortcuts: String(before.shortcuts.length), search: String(before.engines.filter(e => e.enabled).length), unknown: unknown ? String(unknown) : '', unknownHidden: !unknown }, 'badges reflect initial configuration');
  await cdp.evaluate(`commit(c => { c.shortcuts.items.push({ id: 'e2e-badge', type: 'shortcut', title: 'Badge fixture', url: 'https://example.com/badge' }); c.engines.find(e => e.id !== c.defaultEngineId && e.enabled).enabled = false; c.interactions.blankRightClick = 'e2e.missing'; });`);
  check(await badgeValues(), { shortcuts: String(before.shortcuts.length + 1), search: String(before.engines.filter(e => e.enabled).length - 1), unknown: String(unknown + 1), unknownHidden: false }, 'badges update live after configuration changes');
  await cdp.evaluate(`commit(c => Object.assign(c, { shortcuts: { ...c.shortcuts, items: ${JSON.stringify(before.shortcuts)} }, engines: ${JSON.stringify(before.engines)}, interactions: ${JSON.stringify(before.interactions)} }));`);
  check(await cdp.evaluate('document.querySelector("#nav-badge-interactions").hidden'), !unknown, 'warning badge clears when binding is repaired');
}
async function navigate(url) {
  await cdp.send('Page.navigate', { url });
  await cdp.wait(`location.href === ${JSON.stringify(url)} && document.documentElement.dataset.ready === 'true'`, `ready at ${url}`);
  await cdp.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
}
async function key(key, code, modifiers = 0) {
  // Native dialog cancellation needs the platform Escape keycode, beyond DOM key/code.
  const nativeKey = key === 'Escape' ? { windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 } : {};
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, ...nativeKey });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, ...nativeKey });
}

try {
  assert.ok(browserPath, 'Install Chrome/Edge or set BROWSER_PATH');
  server = http.createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    // Invalid image data exercises favicon decoding failure without a network failure.
    if (pathname === '/broken-icon.png') { response.writeHead(200, { 'Content-Type': 'image/png' }); response.end('invalid image'); return; }
    if (pathname === '/wallpaper.png') {
      response.writeHead(200, { 'Content-Type': 'image/png' });
      response.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=', 'base64')); return;
    }
    const filename = path.resolve(frontend, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!filename.startsWith(path.resolve(frontend) + path.sep)) { response.writeHead(403); response.end(); return; }
    const contents = await readFile(filename).catch(() => null);
    if (!contents) { response.writeHead(404); response.end(); return; }
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
    response.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); response.end(contents);
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`, home = `${origin}/index.html`;
  child = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions', '--window-size=1440,1000', 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let browserLog = '', launchError;
  child.stderr.on('data', data => { browserLog = (browserLog + data).slice(-12000); });
  child.on('error', error => { launchError = error; });
  let port;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (launchError) throw launchError;
    if (child.exitCode !== null) throw new Error(`Browser exited ${child.exitCode}: ${browserLog}`);
    const active = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    if (active) { port = Number(active.split('\n')[0]); break; }
    await delay(50);
  }
  assert.ok(port, `Browser did not expose CDP: ${browserLog}`);
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find(target => target.type === 'page'); assert.ok(page);
  const socket = new WebSocket(page.webSocketDebuggerUrl); await once(socket, 'open'); cdp = new CDP(socket);
  cdp.on('Runtime.consoleAPICalled', event => { if (event.type === 'error') consoleErrors.push({ phase, text: event.args.map(arg => arg.value || arg.description).join(' ') }); });
  cdp.on('Runtime.exceptionThrown', event => pageErrors.push({ phase, text: event.exceptionDetails.exception?.description || event.exceptionDetails.text }));
  cdp.on('Network.requestWillBeSent', event => requests.push({ phase, url: event.request.url }));
  await Promise.all([cdp.send('Page.enable'), cdp.send('Runtime.enable'), cdp.send('Network.enable')]);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  console.log(`Browser: ${version.Browser}; Node ${process.version}; ${os.platform()} ${os.arch()}; fresh profile; viewport 1440x1000`);

  await group('cold start, local-only requests and Quick Start guide', async () => {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((records, observer) => { if (document.documentElement?.dataset.ready === 'true') { window.__interactiveMs = performance.now(); observer.disconnect(); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ready'] });` });
    await navigate(home); await delay(150);
    check(await cdp.evaluate('document.documentElement.dataset.ready'), 'true', 'ready marker');
    check(await cdp.evaluate('document.title'), 'MyTabs', 'MyTabs page title');
    check(await cdp.evaluate('cfg().shortcuts.items.length'), 0, 'fresh install has no shortcuts');
    check(await cdp.evaluate('cfg().welcomeDismissed'), false, 'first-run guide is not dismissed');
    check(await cdp.evaluate('document.querySelector("#quickstart").hidden'), false, 'Quick Start shown on first launch');
    check(await cdp.evaluate('document.querySelector("#hint").hidden'), true, 'hint hidden while Quick Start is visible');
    check(await cdp.evaluate('document.querySelector("#w-clock").hidden'), true, 'clock hidden');
    check(await cdp.evaluate('document.querySelector("#w-shortcuts").hidden && !document.querySelector("#board").open'), true, 'shortcuts hidden');
    check(await cdp.evaluate('document.querySelector("#q").getBoundingClientRect().width > 0'), true, 'search visible');
    const external = requests.filter(request => !request.url.startsWith(origin + '/') && !/^(data|blob):/.test(request.url));
    check(external, [], 'cold start makes zero external requests'); check(consoleErrors, [], 'no console errors'); check(pageErrors, [], 'no uncaught exceptions');
    const interactive = await cdp.evaluate('window.__interactiveMs');
    check(Number.isFinite(interactive) && interactive > 0, true, 'interactive load measured');
    console.log(`Cold interactive: ${interactive.toFixed(1)} ms; requests ${requests.length}; external requests ${external.length} (single measured cold load, not P95)`);
    for (const selector of ['#qs-close', '#qs-dismiss']) {
      if (selector === '#qs-dismiss') await cdp.evaluate('commit(c => { c.welcomeDismissed = false; })');
      check(await cdp.evaluate('document.querySelector("#quickstart").hidden'), false, `${selector} starts with visible guide`);
      check(await cdp.evaluate(`(() => { document.querySelector('${selector}').click(); return { hidden: document.querySelector('#quickstart').hidden, dismissed: cfg().welcomeDismissed }; })()`), { hidden: true, dismissed: true }, `${selector} dismisses guide synchronously`);
      await cdp.wait('Platform.storage.readSync().revision === state.revision');
      await navigate(home);
      check(await cdp.evaluate('({ hidden: document.querySelector("#quickstart").hidden, dismissed: cfg().welcomeDismissed })'), { hidden: true, dismissed: true }, `${selector} dismissal persists across reload`);
    }
    await cdp.evaluate('commit(c => { c.welcomeDismissed = false; })');
    await click('#qs-add');
    check(await cdp.evaluate('({ editor: document.querySelector("#editor").open, hidden: document.querySelector("#quickstart").hidden, dismissed: cfg().welcomeDismissed })'), { editor: true, hidden: true, dismissed: true }, 'Quick Start add opens shortcut editor and dismisses guide');
    check(await cdp.evaluate(`!!document.querySelector('#editor-body input[placeholder="https://example.com"]')`), true, 'Quick Start opens the Add Shortcut form');
    await click('#editor-cancel'); await cdp.wait('!document.querySelector("#editor").open');
  });

  await group('context-menu interactions and settings anti-lockout', async () => {
    const context = target => cdp.evaluate(`(() => { const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }); document.querySelector(${JSON.stringify(target)}).dispatchEvent(event); return { prevented: event.defaultPrevented, board: document.querySelector('#board').open }; })()`);
    check(await context('#stage'), { prevented: true, board: true }, 'default blank right-click');
    await cdp.evaluate(`document.querySelector('#board').close(); commit(c => { c.interactions.blankRightClick = null; });`);
    check(await context('#stage'), { prevented: false, board: false }, 'unbound blank right-click preserves default');
    await cdp.evaluate(`commit(c => { c.interactions.blankRightClick = 'shortcuts.toggle'; });`);
    check(await context('#q'), { prevented: false, board: false }, 'input right-click preserves default');
    await cdp.evaluate(`commit(c => { for (const key of Object.keys(c.interactions)) c.interactions[key] = null; c.appearance.settingsEntry = 'hidden'; }); document.querySelector('#q').focus();`);
    await key(',', 'Comma', 2);
    check(await cdp.evaluate('document.querySelector("#settings").open'), true, 'Ctrl+, opens settings with all interactions disabled');
    await cdp.evaluate(`document.querySelector('#settings').close(); commit(c => { c.interactions = defaultConfig().interactions; c.appearance.settingsEntry = 'search'; });`);
  });

  await group('prefix routing, direct URLs and local suggestions', async () => {
    await cdp.evaluate(`commit(c => { c.shortcuts.items = [{ id: 'e2e-github', type: 'shortcut', title: 'GitHub', url: 'https://github.com/', icon: { kind: 'letter' } }]; });`);
    // Observe the real submission destination at the browser boundary without navigating to an external service.
    await cdp.evaluate(`window.__opened = []; window.open = (url) => { window.__opened.push(url); return {}; };`);
    await fill('#q', 'gh react');
    check(await cdp.evaluate('({ id: lastRoute.engine.id, prefix: lastRoute.viaPrefix, query: lastRoute.query })'), { id: 'github', prefix: true, query: 'react' }, 'prefix route');
    await key('Enter', 'Enter');
    check(await cdp.evaluate('window.__opened.at(-1)'), 'https://github.com/search?q=react', 'submitted GitHub URL');
    await fill('#q', 'github.com'); await key('Enter', 'Enter');
    check(await cdp.evaluate('window.__opened.at(-1)'), 'https://github.com', 'submitted direct URL');
    await fill('#q', 'GitHub');
    check(await cdp.evaluate(`sug.items.some(row => row.type === 'shortcut' && row.item.title === 'GitHub') && document.querySelector('#suggest').textContent.includes('GitHub')`), true, 'local suggestion visible');
    await click('#clear-btn');
  });

  await group('subdomain brand icon renders synchronously and can be disabled', async () => {
    const before = await cdp.evaluate('structuredClone(cfg().shortcuts)'), requestStart = requests.length;
    await cdp.evaluate(`commit(c => { c.shortcuts.items = []; c.shortcuts.iconSource = 'auto'; c.shortcuts.brandIcons = true; c.shortcuts.fallbackStyle = 'emblem'; }); openBoard();`);
    await click('#board-add');
    await fill('#editor-body input[type="text"]', 'DeepSeek Platform');
    await fill('#editor-body input[placeholder="https://example.com"]', 'https://platform.deepseek.com/');
    // Read in the save handler's turn: no timeout, animation frame or network wait can hide a delayed brand render.
    const immediate = await cdp.evaluate(`(() => {
      const start = performance.now(); document.querySelector('#editor-save').click();
      const item = cfg().shortcuts.items.find(s => s.url === 'https://platform.deepseek.com/');
      const avatar = document.querySelector('#board-grid .avatar[data-shortcut-id="' + item.id + '"]');
      return { brand: !!avatar.querySelector('.avatar__fallback--brand .avatar__brand-svg svg'),
        image: !!avatar.querySelector('img'), state: avatar.dataset.iconState, elapsedMs: performance.now() - start };
    })()`);
    check(immediate.brand, true, 'subdomain brand SVG exists at 0 ms wait immediately after adding');
    check(immediate.image, false, 'offline brand creates no external image element');
    check(immediate.state, 'fallback', 'built-in brand needs no asynchronous image load');
    await cdp.wait('!document.querySelector("#editor").open');
    await cdp.evaluate('document.querySelector("#board").close()');
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    await click('[data-bind="shortcuts.brandIcons"]');
    await cdp.evaluate('document.querySelector("#settings").close(); openBoard()');
    check(await cdp.evaluate(`(() => { const a = document.querySelector('#board-grid .avatar'); return {
      enabled: cfg().shortcuts.brandIcons, brand: !!a.querySelector('.avatar__fallback--brand'),
      emblem: !!a.querySelector('.avatar__motif svg') && !!a.querySelector('.avatar__mark svg')
    }; })()`), { enabled: false, brand: false, emblem: true }, 'disabling brands restores the regular geometric emblem');
    const external = requests.slice(requestStart).filter(request => !request.url.startsWith(origin + '/') && !/^(data|blob):/.test(request.url));
    check(external, [], 'adding a subdomain brand and disabling it makes zero external requests');
    console.log(`Brand first render: 0 ms wait, synchronous save/render ${immediate.elapsedMs.toFixed(2)} ms; external requests ${external.length}`);
    await cdp.evaluate(`document.querySelector('#board').close(); commit(c => { c.shortcuts = ${JSON.stringify(before)}; });`);
  });

  await group('icon settings gate origin fetching, validate templates and reset failed cache', async () => {
    const before = await cdp.evaluate('structuredClone(cfg().shortcuts)'), consoles = consoleErrors.length, exceptions = pageErrors.length;
    await cdp.evaluate('commit(c => { c.shortcuts.items = []; })');
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    check(await cdp.evaluate('({ extension: Platform.isExtension, disabled: document.querySelector(\'[data-bind="shortcuts.originFetch"]\').disabled, enabled: cfg().shortcuts.originFetch })'), { extension: false, disabled: true, enabled: false }, 'origin fetching is disabled in Web preview');
    check(await cdp.evaluate('({ disabled: document.querySelector(\'select[data-bind="shortcuts.thirdPartyFavicon"]\').disabled, value: document.querySelector(\'select[data-bind="shortcuts.thirdPartyFavicon"]\').value })'), { disabled: true, value: 'faviconim' }, 'default third-party provider is faviconim and locked in auto mode');
    await click('[data-bind="shortcuts.iconSource"] [data-value="thirdparty"]');
    check(await cdp.evaluate('document.querySelector(\'select[data-bind="shortcuts.thirdPartyFavicon"]\').disabled'), false, 'thirdparty source unlocks provider select');
    const input = '[data-bind="shortcuts.customFaviconTemplate"]', template = `${origin}/favicon?host={host}&url={url}`;
    check(await cdp.evaluate(`document.querySelector(${JSON.stringify(input)}).disabled`), true, 'custom template is locked for a built-in provider');
    await cdp.evaluate(`(() => { const el = document.querySelector('select[data-bind="shortcuts.thirdPartyFavicon"]'); el.value = 'custom'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    check(await cdp.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(input)}); return !el.disabled && el.getClientRects().length > 0 && !el.closest('.row').classList.contains('is-off'); })()`), true, 'custom provider reveals an enabled template input');
    await fill(input, template);
    await cdp.evaluate(`document.querySelector(${JSON.stringify(input)}).dispatchEvent(new Event('change', { bubbles: true }))`);
    check(await cdp.evaluate(`({ template: cfg().shortcuts.customFaviconTemplate, invalid: document.querySelector(${JSON.stringify(input)}).getAttribute('aria-invalid'), status: document.querySelector('#settings-status').textContent })`), { template, invalid: 'false', status: '' }, 'valid template saves without an error');
    await cdp.wait('Platform.storage.readSync().revision === state.revision');
    await navigate(home); await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    check(await cdp.evaluate(`({ source: cfg().shortcuts.iconSource, provider: cfg().shortcuts.thirdPartyFavicon, value: document.querySelector(${JSON.stringify(input)}).value })`), { source: 'thirdparty', provider: 'custom', value: template }, 'custom provider and template persist after reload');
    await fill(input, 'javascript:{host}');
    await cdp.evaluate(`document.querySelector(${JSON.stringify(input)}).dispatchEvent(new Event('change', { bubbles: true }))`);
    check(await cdp.evaluate(`({ invalid: document.querySelector(${JSON.stringify(input)}).getAttribute('aria-invalid'), template: cfg().shortcuts.customFaviconTemplate, error: document.querySelector('#settings-status').dataset.kind })`), { invalid: 'true', template, error: 'error' }, 'invalid template is marked and preserves the saved valid template');
    await textButton('settings.clearFailCache');
    await cdp.wait('document.querySelector("#settings-status").textContent === t("settings.clearFailCacheDone")', 'failed cache reset completes');
    check(consoleErrors.length, consoles, 'failed cache reset has zero console errors');
    check(pageErrors.length, exceptions, 'failed cache reset has zero uncaught exceptions');
    await cdp.evaluate(`document.querySelector('#settings').close(); commit(c => { c.shortcuts = ${JSON.stringify(before)}; });`);
  });

  await group('clipboard PNG paste selects asset mode and decodes a local blob preview', async () => {
    await cdp.evaluate('openBoard()'); await click('#board-add');
    check(await cdp.evaluate('document.querySelector(\'#editor-body [data-value="auto"]\').getAttribute("aria-checked")'), 'true', 'new shortcut starts in automatic icon mode');
    const pasted = await cdp.evaluate(`(async () => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      canvas.getContext('2d').fillRect(0, 0, 1, 1);
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const clipboardData = new DataTransfer(); clipboardData.items.add(new File([png], 'clipboard.png', { type: 'image/png' }));
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData });
      document.querySelector('#editor-body input[type="text"]').dispatchEvent(event);
      return { prevented: event.defaultPrevented, kind: event.clipboardData.items[0].kind, type: event.clipboardData.items[0].type };
    })()`);
    check(pasted, { prevented: true, kind: 'file', type: 'image/png' }, 'Ctrl+V image paste is consumed from real clipboardData items');
    await cdp.wait(`(() => { const img = document.querySelector('#editor .icon-preview img'); return img?.complete && img.naturalWidth > 0; })()`, 'pasted icon preview decodes');
    check(await cdp.evaluate(`(() => { const img = document.querySelector('#editor .icon-preview img'); return {
      mode: document.querySelector('#editor-body [data-value="asset"]').getAttribute('aria-checked'),
      auto: document.querySelector('#editor-body [data-value="auto"]').getAttribute('aria-checked'),
      blob: img.src.startsWith('blob:'), width: img.naturalWidth, height: img.naturalHeight,
      visible: img.getClientRects().length > 0, error: document.querySelector('#editor-error').textContent
    }; })()`), { mode: 'true', auto: 'false', blob: true, width: 1, height: 1, visible: true, error: '' }, 'paste selects asset mode and renders a valid visible 1x1 blob image');
    await click('#editor-cancel'); await cdp.wait('!document.querySelector("#editor").open');
    await cdp.evaluate('document.querySelector("#board").close()');
  });

  await group('shortcuts, folders, icon fallback, deletion and undo', async () => {
    await cdp.evaluate('commit(c => { c.shortcuts.items = []; });');
    await cdp.evaluate('openBoard()'); await click('#board-add');
    await fill('#editor-body input[type="text"]', 'E2E Shortcut');
    await fill('#editor-body input[placeholder="https://example.com"]', `${origin}/destination`);
    await click('#editor-body [data-value="remote"]');
    await fill('#editor-body input[placeholder="https://example.com/icon.png"]', `${origin}/broken-icon.png`);
    await click('#editor-save'); await cdp.wait('!document.querySelector("#editor").open');
    const shortcutId = await cdp.evaluate('cfg().shortcuts.items.find(item => item.title === "E2E Shortcut").id');
    check(typeof shortcutId, 'string', 'shortcut saved by editor');
    await cdp.wait(`document.querySelector('.avatar[data-shortcut-id="${shortcutId}"]').dataset.iconState === 'fallback'`);
    check(await cdp.evaluate(`(() => { const avatar = document.querySelector('.avatar[data-shortcut-id="${shortcutId}"]'); return !!avatar.querySelector('.avatar__fallback') && getComputedStyle(avatar.querySelector('.avatar__fallback')).display !== 'none'; })()`), true, 'broken favicon shows fallback');
    await click('#board-folder'); await fill('#editor-body input', 'E2E Folder'); await click('#editor-save'); await cdp.wait('!document.querySelector("#editor").open');
    const folderId = await cdp.evaluate('cfg().shortcuts.items.find(item => item.title === "E2E Folder").id');
    check(typeof folderId, 'string', 'folder created');
    await click(`#board-grid [data-more="${shortcutId}"]`); await click('#tile-menu [data-act="edit"]');
    await cdp.evaluate(`(() => { const selects = [...document.querySelectorAll('#editor-body select')]; const scope = selects.at(-1); scope.value = ${JSON.stringify(folderId)}; scope.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await click('#editor-save'); await cdp.wait('!document.querySelector("#editor").open');
    check(await cdp.evaluate(`cfg().shortcuts.items.find(item => item.id === '${folderId}').items[0].id`), shortcutId, 'shortcut moved into folder');
    await click(`#board-grid [data-more="${folderId}"]`); await click('#tile-menu [data-act="delete"]');
    await cdp.wait('document.querySelector("#confirm").open'); await click('#confirm-actions [value="keep"]');
    await cdp.wait(`!cfg().shortcuts.items.some(item => item.id === '${folderId}')`);
    check(await cdp.evaluate(`cfg().shortcuts.items.some(item => item.id === '${shortcutId}')`), true, 'delete nonempty folder keeps members at root');
    await click('#board-undo');
    check(await cdp.evaluate(`cfg().shortcuts.items.find(item => item.id === '${folderId}').items[0].id`), shortcutId, 'undo restores folder and members');
    await cdp.evaluate('document.querySelector("#board").close()');
  });

  await group('clock, layout editing, locale labels and reload persistence', async () => {
    await click('#search-settings-btn'); await click('#rail [data-sec="appearance"]');
    await click('#pane [data-sec="appearance"] [data-bind="clock.show"]');
    check(await cdp.evaluate('!document.querySelector("#w-clock").hidden && document.querySelector("#w-clock").textContent.trim().length > 0'), true, 'clock enabled');
    await cdp.evaluate('document.querySelector("#settings").close(); setEditMode(true); document.querySelector("#w-search").focus()');
    const before = await cdp.evaluate('cfg().layout.search.x'); await key('ArrowRight', 'ArrowRight');
    check(await cdp.evaluate('cfg().layout.search.x'), +(before + 0.01).toFixed(4), 'layout edit moves search with keyboard');
    await key('Escape', 'Escape'); check(await cdp.evaluate('document.documentElement.dataset.edit'), 'false', 'escape exits layout edit');
    const moved = await cdp.evaluate('cfg().layout.search.x'); await navigate(home);
    check(await cdp.evaluate('cfg().layout.search.x'), moved, 'layout persisted'); check(await cdp.evaluate('!document.querySelector("#w-clock").hidden'), true, 'clock persisted');
    await click('#search-settings-btn'); await click('#rail [data-sec="appearance"]');
    const labels = {};
    const expectedLabels = { 'zh-CN': ['设置', '快捷方式', '布局编辑'], en: ['Settings', 'Shortcuts', 'Edit Layout'], 'zh-TW': ['設定', '捷徑', '版面編輯'] };
    for (const locale of ['zh-CN', 'en', 'zh-TW', 'zh-CN']) {
      await click(`#pane [data-sec="appearance"] [data-bind="appearance.locale"] [data-value="${locale}"]`);
      await cdp.wait(`document.documentElement.lang === '${locale}' && document.title === t('app.title') && document.querySelector('#settings-title').textContent === t('settings.title')`);
      const localized = await cdp.evaluate(`({ title: document.title, labels: ['#settings-title', '#board-title', '#editbar-title'].map(selector => document.querySelector(selector).textContent), input: document.querySelector('#q').getAttribute('aria-label'), expected: t('search.ariaInput') })`);
      labels[locale] = localized.labels[0];
      check(localized.title, 'MyTabs', `${locale} keeps MyTabs title`);
      check(localized.labels, expectedLabels[locale], `${locale} settings, board and layout labels`);
      check(localized.input, localized.expected, `${locale} search label`);
      await navigate(home); check(await cdp.evaluate('document.documentElement.lang'), locale, `${locale} persists after reload`);
      await click('#search-settings-btn'); await click('#rail [data-sec="appearance"]');
    }
    check(new Set(Object.values(labels)).size, 3, 'three localized settings labels');
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('JSON preview gating, credential warnings, valid import and undo', async () => {
    await cdp.evaluate(`commit(c => { c.shortcuts.items = [{ id: 'e2e-import-existing', type: 'shortcut', title: 'Before import', url: 'https://example.com/before', icon: { kind: 'letter' } }, { id: 'e2e-import-folder', type: 'folder', title: 'Import folder', items: [] }]; });`);
    await click('#search-settings-btn'); await click('#rail [data-sec="data"]');
    await cdp.evaluate('document.querySelector("#pane [data-sec=data] details").open = true');
    await textButton('settings.fillBad');
    check(await cdp.evaluate(`(() => { const b = [...document.querySelectorAll('#pane button')].find(b => b.textContent.trim() === t('settings.doImport')); return b.disabled && document.querySelector('.import__list').textContent.includes('/items/'); })()`), true, 'bad example blocks import and reports pointers');
    await click('#only-valid');
    check(await cdp.evaluate(`!([...document.querySelectorAll('#pane button')].find(b => b.textContent.trim() === t('settings.doImport'))).disabled`), true, 'only valid unlocks partial import');
    const payload = { schemaVersion: 1, type: 'shortcuts', items: [{ type: 'shortcut', title: 'Imported E2E', url: 'https://example.com/e2e?token=example' }] };
    await fill('#pane textarea', JSON.stringify(payload)); await textButton('settings.preview');
    check(await cdp.evaluate('document.querySelector(".import__warn").textContent.includes("token")'), true, 'credential warning rendered');
    const before = await cdp.evaluate('JSON.stringify(exportShortcuts(cfg().shortcuts.items))');
    await textButton('settings.doImport'); await cdp.wait('cfg().shortcuts.items.some(item => item.title === "Imported E2E")');
    check(await cdp.evaluate('document.querySelector("#import-status").dataset.kind'), 'ok', 'valid import succeeds');
    await click('#import-status button'); await cdp.wait(`JSON.stringify(exportShortcuts(cfg().shortcuts.items)) === ${JSON.stringify(before)}`);
    check(await cdp.evaluate('JSON.stringify(exportShortcuts(cfg().shortcuts.items))'), before, 'import undo restores prior state');
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('grouped settings navigation and live badges in the home drawer', async () => {
    await click('#search-settings-btn');
    await checkSettingsNavigation();
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('JSON import and desktop placement tutorial dialogs', async () => {
    await click('#search-settings-btn');
    await cdp.evaluate('Promise.allSettled(document.querySelector("#settings").getAnimations().map(animation => animation.finished))');
    await click('#rail [data-sec="data"]');
    await click('[data-help="json-import"]', true);
    check(await cdp.evaluate('document.querySelector("#help-dialog").open'), true, 'JSON tutorial opens');
    const steps = await cdp.evaluate('[...document.querySelectorAll("#help-dialog .help-step")].map(el => ({ number: el.querySelector(".help-step__num").textContent, title: !!el.querySelector(".help-step__title").textContent.trim(), text: !!el.querySelector(".help-step__text").textContent.trim() }))');
    check(steps.length > 0, true, 'tutorial contains steps');
    check(steps, steps.map((_, index) => ({ number: String(index + 1), title: true, text: true })), 'tutorial steps are numbered and populated');
    check(await cdp.evaluate(`JSON.parse(document.querySelector('#help-dialog .help-code').textContent).type`), 'shortcuts', 'tutorial includes valid JSON example');
    check(await cdp.evaluate('!!document.querySelector("#help-dialog .help-tip").textContent.trim()'), true, 'tutorial includes a tip');
    check(await cdp.evaluate('[...document.querySelectorAll("#help-foot button")].map(el => el.textContent.trim())'), await cdp.evaluate('[t("settings.copyPrompt"), t("settings.copyExample"), t("help.close")]'), 'tutorial has copy and close actions');
    await click('#help-close'); await cdp.wait('!document.querySelector("#help-dialog").open');
    check(await cdp.evaluate('document.querySelector("#settings").open'), true, 'closing help preserves settings drawer');
    await click('[data-help="json-import"]', true);
    await cdp.evaluate('Promise.allSettled(document.querySelector("#help-dialog").getAnimations({ subtree: true }).map(animation => animation.finished))');
    check(await cdp.evaluate('document.querySelector("#help-dialog").open && document.querySelector("#settings").open'), true, 'tutorial reopens above settings');
    await key('Escape', 'Escape');
    await cdp.wait('!document.querySelector("#help-dialog").open');
    check(await cdp.evaluate('document.querySelector("#settings").open'), true, 'Esc closes only topmost tutorial');
    await click('#rail [data-sec="shortcuts"]'); await click('[data-help="shortcut-placement"]');
    check(await cdp.evaluate('document.querySelector("#help-dialog").open && document.querySelector("#help-title").textContent === getHelpTopic("shortcut-placement").title && document.querySelectorAll("#help-dialog .help-step").length > 0'), true, 'desktop placement guide opens with steps');
    await click('#help-close'); await cdp.wait('!document.querySelector("#help-dialog").open');
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('desktop grid and free placement, pointer drag, persistence and tidy', async () => {
    await cdp.evaluate(`commit(c => { c.shortcuts.items = [{ id: 'e2e-drag-a', type: 'shortcut', title: 'Drag A', url: '${origin}/drag-a', icon: { kind: 'remote', ref: '${origin}/wallpaper.png' } }, { id: 'e2e-drag-b', type: 'shortcut', title: 'Drag B', url: '${origin}/drag-b', icon: { kind: 'letter' } }, { id: 'e2e-drag-folder', type: 'folder', title: 'Drag folder', items: [] }]; });`);
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    await click('[data-bind="shortcuts.mode"] [data-value="always"]');
    await click('[data-bind="shortcuts.placement"] [data-value="grid"]');
    check(await cdp.evaluate('!document.querySelector("#w-shortcuts").hidden && document.querySelector("#home-grid").classList.contains("grid--grid") && document.querySelector("#home-grid").classList.contains("grid--show-grid")'), true, 'always-visible grid with alignment guides');
    check(await cdp.evaluate('[...document.querySelectorAll("#home-grid .tile")].map(el => ({ col: el.style.gridColumn, row: el.style.gridRow }))'), await cdp.evaluate('cfg().shortcuts.items.map(item => { const p = resolveGridPositions(cfg().shortcuts.items, Number(document.querySelector("#home-grid").dataset.cols)).map[item.id]; return { col: String(p.col + 1), row: String(p.row + 1) }; })'), 'every tile has an explicit resolved grid cell');
    await cdp.evaluate('Promise.allSettled(document.querySelector("#stage").getAnimations({ subtree: true }).map(animation => animation.finished))');
    check(await cdp.evaluate(`(() => { const grid = document.querySelector('#home-grid'), style = getComputedStyle(grid), cellH = Number(grid.dataset.cellH), colW = grid.getBoundingClientRect().width / Number(grid.dataset.cols); return style.padding === '0px' && style.gap === '0px' && [...grid.querySelectorAll('.tile')].every(tile => { const r = tile.getBoundingClientRect(); return Math.abs(r.width - colW) < 1 && Math.abs(r.height - cellH) < 1; }); })()`), true, 'grid cells use zero padding and gap with pixel-aligned dimensions');
    check(await cdp.evaluate('document.querySelectorAll(".tile__main").length > 0 && [...document.querySelectorAll(".tile__main")].every(el => el.draggable === false)'), true, 'every tile main suppresses native dragging');
    check(await cdp.evaluate('document.querySelectorAll(".avatar__img").length > 0 && [...document.querySelectorAll(".avatar__img")].every(el => el.draggable === false)'), true, 'avatar image fixtures suppress native dragging');
    check(await cdp.evaluate(`(() => { const event = new DragEvent('dragstart', { bubbles: true, cancelable: true }); document.querySelector('#home-grid .tile__main').dispatchEvent(event); return event.defaultPrevented; })()`), true, 'bubbling native dragstart is canceled');
    check(await cdp.evaluate('reduced()'), false, 'drag regressions run with animations enabled');
    await click('[data-bind="shortcuts.showGrid"]');
    check(await cdp.evaluate('cfg().shortcuts.showGrid === false && !document.querySelector("#home-grid").classList.contains("grid--show-grid")'), true, 'grid guides can be hidden');
    await click('[data-bind="shortcuts.showGrid"]');
    check(await cdp.evaluate('cfg().shortcuts.showGrid && document.querySelector("#home-grid").classList.contains("grid--show-grid")'), true, 'grid guides can be restored');
    await click('[data-bind="shortcuts.placement"] [data-value="free"]');
    check(await cdp.evaluate('document.querySelector("#home-grid").classList.contains("grid--free") && !document.querySelector("#home-grid").classList.contains("grid--grid") && !document.querySelector("#home-grid").classList.contains("grid--show-grid")'), true, 'free placement changes grid classes');
    check(await cdp.evaluate('[...document.querySelectorAll("#home-grid .tile")].every(el => ["--tx", "--ty"].every(name => { const value = el.style.getPropertyValue(name); return value !== "" && Number(value) >= 0.06 && Number(value) <= 0.94; }))'), true, 'free tiles carry normalized coordinates');
    await cdp.evaluate('document.querySelector("#settings").close()');
    await cdp.evaluate('Promise.allSettled(document.querySelector("#stage").getAnimations({ subtree: true }).map(animation => animation.finished))');
    // Inspect the replacement tile synchronously on release so a replay cannot finish before the assertion.
    const freeDrag = await cdp.evaluate(`(() => {
      const grid = document.querySelector('#home-grid'), tile = grid.querySelector('.tile[data-type="shortcut"]'), main = tile.querySelector('.tile__main');
      const r = tile.getBoundingClientRect(), mr = main.getBoundingClientRect(), gr = grid.getBoundingClientRect();
      const x = mr.left + mr.width / 2, y = mr.top + mr.height / 2;
      const tx = x + gr.left + gr.width * 0.78 - (r.left + r.width / 2), ty = y + gr.top + gr.height * 0.82 - (r.top + r.height / 2);
      main.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, button: 0, buttons: 1, clientX: x, clientY: y }));
      grid.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 8, buttons: 1, clientX: tx, clientY: ty }));
      grid.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, button: 0, clientX: tx, clientY: ty }));
      const rendered = grid.querySelector('.tile[data-id="' + tile.dataset.id + '"]'), pos = cfg().shortcuts.items.find(item => item.id === tile.dataset.id).pos;
      return { replaced: rendered !== tile, moved: Math.hypot(tx - x, ty - y) > 20, pos, animations: rendered.getAnimations().length,
        style: { x: Number(rendered.style.getPropertyValue('--tx')), y: Number(rendered.style.getPropertyValue('--ty')) } };
    })()`);
    check(freeDrag.replaced && freeDrag.moved, true, 'free pointer drag moves and renders a replacement tile');
    check(Math.abs(freeDrag.pos.x - 0.78) < 0.005 && Math.abs(freeDrag.pos.y - 0.82) < 0.005, true, 'free pointer drag saves the target normalized coordinates');
    check(freeDrag.style, freeDrag.pos, 'free replacement tile renders at its saved target');
    check(freeDrag.animations, 0, 'free drop has zero FLIP replay animations immediately after release');
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    await click('[data-bind="shortcuts.placement"] [data-value="grid"]');
    await cdp.evaluate('document.querySelector("#settings").close()');
    await cdp.evaluate('Promise.allSettled(document.querySelector("#stage").getAnimations({ subtree: true }).map(animation => animation.finished))');
    // Start slightly off-center to leave a small snap animation whose source must be the dropped rect.
    const drag = await cdp.evaluate(`(() => { const grid = document.querySelector('#home-grid'), tile = grid.querySelector('.tile[data-type="shortcut"]'), main = tile.querySelector('.tile__main'); const r = main.getBoundingClientRect(), gr = grid.getBoundingClientRect(), cols = Number(grid.dataset.cols); return { id: tile.dataset.id, x: r.left + r.width / 2 + 12, y: r.top + r.height / 2, tx: gr.left + (cols - 0.5) * gr.width / cols, ty: gr.top + 2.5 * Number(grid.dataset.cellH), col: cols - 1, row: 2 }; })()`);
    const gridDrop = await cdp.evaluate(`(() => {
      const d = ${JSON.stringify(drag)}, grid = document.querySelector('#home-grid'), tile = grid.querySelector('.tile[data-id="' + d.id + '"]'), main = tile.querySelector('.tile__main');
      const origin = tile.getBoundingClientRect();
      main.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, button: 0, buttons: 1, clientX: d.x, clientY: d.y }));
      grid.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, buttons: 1, clientX: d.tx, clientY: d.ty }));
      const dropped = tile.getBoundingClientRect();
      grid.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, button: 0, clientX: d.tx, clientY: d.ty }));
      const rendered = grid.querySelector('.tile[data-id="' + d.id + '"]'), animations = rendered.getAnimations(), gr = grid.getBoundingClientRect();
      const left = gr.left + d.col * gr.width / Number(grid.dataset.cols), top = gr.top + d.row * Number(grid.dataset.cellH);
      return { moved: Math.hypot(dropped.left - origin.left, dropped.top - origin.top) > 20,
        animations: animations.length, translate: animations[0]?.effect.getKeyframes()[0].translate,
        expectedTranslate: [dropped.left - left, dropped.top - top] };
    })()`);
    const expected = { col: drag.col, row: drag.row };
    check(await cdp.evaluate(`(() => { const { col, row } = cfg().shortcuts.items.find(item => item.id === ${JSON.stringify(drag.id)}).pos; return { col, row }; })()`), expected, 'pointer drag saves target grid cell');
    check(gridDrop.moved && gridDrop.animations === 1, true, 'grid drop animates only the residual snap after a real move');
    const snapTranslate = gridDrop.translate.split(/\s+/).map(Number.parseFloat);
    check(snapTranslate.every((value, index) => Math.abs(value - gridDrop.expectedTranslate[index]) < 1), true, 'grid FLIP starts at droppedRect rather than the original slot');
    await cdp.evaluate(`Promise.allSettled(document.querySelector('#home-grid .tile[data-id="${drag.id}"]').getAnimations().map(animation => animation.finished))`);
    check(await cdp.evaluate(`(() => { const grid = document.querySelector('#home-grid'), tile = grid.querySelector('.tile[data-id="${drag.id}"]'), gr = grid.getBoundingClientRect(), r = tile.getBoundingClientRect(); return Math.abs(r.left - gr.left - ${drag.col} * gr.width / Number(grid.dataset.cols)) < 1 && Math.abs(r.top - gr.top - ${drag.row} * Number(grid.dataset.cellH)) < 1 && tile.getAnimations().length === 0; })()`), true, 'grid tile settles exactly into the target cell');
    check(await cdp.evaluate('document.querySelector("#home-grid").classList.contains("is-sorting") || document.body.classList.contains("is-dragging")'), false, 'drag cleans up temporary state');
    await cdp.wait(`Platform.storage.readSync().revision === state.revision`);
    await navigate(home);
    check(await cdp.evaluate(`(() => { const { col, row } = cfg().shortcuts.items.find(item => item.id === ${JSON.stringify(drag.id)}).pos; return { col, row }; })()`), expected, 'drag position persists across reload');
    check(await cdp.evaluate(`(() => { const tile = document.querySelector('#home-grid .tile[data-id="${drag.id}"]'); return { col: tile.style.gridColumn, row: tile.style.gridRow }; })()`), { col: String(drag.col + 1), row: String(drag.row + 1) }, 'persisted tile renders in saved cell');
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]'); await textButton('settings.tidyPositions');
    check(await cdp.evaluate('cfg().shortcuts.items.every(item => !Object.hasOwn(item, "pos"))'), true, 'tidy clears all root custom positions');
    await cdp.wait('Platform.storage.readSync().revision === state.revision'); await navigate(home);
    check(await cdp.evaluate('cfg().shortcuts.items.every(item => !Object.hasOwn(item, "pos"))'), true, 'tidy persists across reload');
  });

  await group('shortcut label presets, custom RGB, bold and stroke live preview persist', async () => {
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    const labelStyles = () => cdp.evaluate('["#label-preview", "#home-grid"].map(selector => { const style = document.querySelector(selector).style; return { color: style.getPropertyValue("--label-color"), weight: style.getPropertyValue("--label-weight"), stroke: style.getPropertyValue("--label-stroke-w") }; })');
    await click('[data-label-preset="white"]');
    check((await labelStyles()).map(style => style.color), ['#ffffff', '#ffffff'], 'white preset updates preview and desktop');
    check(await cdp.evaluate('["r", "g", "b"].map(ch => document.querySelector("#sc-label-" + ch).value)'), ['255', '255', '255'], 'white preset updates RGB inputs');
    await click('[data-label-preset="black"]');
    check((await labelStyles()).map(style => style.color), ['#111316', '#111316'], 'black preset updates preview and desktop');
    check(await cdp.evaluate('["r", "g", "b"].map(ch => document.querySelector("#sc-label-" + ch).value)'), ['17', '19', '22'], 'black preset updates RGB inputs');
    for (const [channel, value] of [['r', '255'], ['g', '128'], ['b', '0']]) await fill(`#sc-label-${channel}`, value);
    check((await labelStyles()).map(style => style.color), ['#ff8000', '#ff8000'], 'custom RGB updates preview and desktop');
    check(await cdp.evaluate('({ mode: cfg().shortcuts.labelColorMode, hex: cfg().shortcuts.labelColor })'), { mode: 'custom', hex: '#ff8000' }, 'custom RGB commits color configuration');
    await click('[data-bind="shortcuts.labelBold"]'); await click('[data-bind="shortcuts.labelStroke"] [data-value="auto"]');
    const expected = Array.from({ length: 2 }, () => ({ color: '#ff8000', weight: '700', stroke: '3px' }));
    check(await labelStyles(), expected, 'bold automatic stroke updates preview and desktop');
    await cdp.wait('Platform.storage.readSync().revision === state.revision'); await navigate(home);
    await click('#search-settings-btn'); await click('#rail [data-sec="shortcuts"]');
    check(await labelStyles(), expected, 'custom color, bold and stroke persist across reload');
    check(await cdp.evaluate('({ bold: cfg().shortcuts.labelBold, stroke: cfg().shortcuts.labelStroke, channels: ["r", "g", "b"].map(ch => document.querySelector("#sc-label-" + ch).value) })'), { bold: true, stroke: 'auto', channels: ['255', '128', '0'] }, 'persisted typography restores settings controls');
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('wallpaper nine-point positioning and SVG rejection', async () => {
    await click('#search-settings-btn'); await click('#rail [data-sec="wallpaper"]');
    await click('[data-bind="wallpaper.kind"] [data-value="remote"]');
    await fill('input[placeholder="https://example.com/wallpaper.jpg"]', `${origin}/wallpaper.png`); await textButton('settings.apply');
    await cdp.wait('cfg().wallpaper.kind === "remote" && document.querySelector(".wall__img")?.naturalWidth > 0');
    const positions = [['top left', '0% 0%'], ['top', '50% 0%'], ['top right', '100% 0%'], ['left', '0% 50%'], ['center', '50% 50%'], ['right', '100% 50%'], ['bottom left', '0% 100%'], ['bottom', '50% 100%'], ['bottom right', '100% 100%']];
    for (const [position, computed] of positions) {
      await click(`[data-bind="wallpaper.position"] [data-value="${position}"]`);
      check(await cdp.evaluate(`({ config: cfg().wallpaper.position, style: getComputedStyle(document.querySelector('.wall__img')).objectPosition, selected: document.querySelector('[data-bind="wallpaper.position"] [data-value="${position}"]').getAttribute('aria-pressed') })`), { config: position, style: computed, selected: 'true' }, `wallpaper anchor ${position}`);
    }
    await fill('input[placeholder="https://example.com/wallpaper.jpg"]', 'https://example.com/wall.SVG?x=1'); await textButton('settings.apply');
    check(await cdp.evaluate('document.querySelector("#wall-status").textContent.includes("SVG")'), true, 'SVG rejection shown');
    check(await cdp.evaluate('cfg().wallpaper.url'), `${origin}/wallpaper.png`, 'invalid SVG preserves working wallpaper');
    await cdp.evaluate('document.querySelector("#settings").close()');
  });

  await group('standalone options page initializes seven sections without errors', async () => {
    const consoles = consoleErrors.length, exceptions = pageErrors.length;
    await navigate(`${origin}/options.html`);
    check(await cdp.evaluate('document.documentElement.dataset.ready'), 'true', 'options ready');
    check(await cdp.evaluate('document.querySelectorAll("#rail button[data-sec]").length'), 7, 'seven settings nav items');
    check(await cdp.evaluate('document.title'), 'MyTabs · 设置', 'MyTabs options title');
    check(await cdp.evaluate('document.title === t("app.optionsTitle")'), true, 'localized options title');
    await checkSettingsNavigation();
    check(consoleErrors.length, consoles, 'options no console errors'); check(pageErrors.length, exceptions, 'options no page errors');
  });

  await group('file protocol initialization without errors', async () => {
    const consoles = consoleErrors.length, exceptions = pageErrors.length;
    await navigate(pathToFileURL(path.join(frontend, 'index.html')).href);
    check(await cdp.evaluate('document.documentElement.dataset.ready'), 'true', 'file ready');
    check(await cdp.evaluate('location.protocol'), 'file:', 'file protocol');
    check(consoleErrors.length, consoles, 'file no console errors'); check(pageErrors.length, exceptions, 'file no page errors');
  });
  check(consoleErrors, [], 'all phases have no console errors'); check(pageErrors, [], 'all phases have no uncaught exceptions');
  console.log(`E2E: ${groups} groups, ${assertions} assertions passed; ${(performance.now() - started).toFixed(1)} ms; console errors 0; uncaught exceptions 0`);
} catch (error) {
  console.error(`FAIL during ${phase}:`, error);
  if (consoleErrors.length || pageErrors.length) console.error(JSON.stringify({ consoleErrors, pageErrors }, null, 2));
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null && child.pid) {
    const exited = once(child, 'exit').catch(() => {});
    if (cdp?.socket.readyState === WebSocket.OPEN) await cdp.send('Browser.close').catch(() => {});
    await Promise.race([exited, delay(2000, undefined, { ref: false })]);
    if (child.exitCode === null) {
      if (process.platform === 'win32') { const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); await once(killer, 'exit'); }
      else child.kill('SIGKILL');
      await exited;
    }
  }
  if (cdp?.socket.readyState === WebSocket.OPEN) cdp.socket.close();
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  assert.equal(path.dirname(path.resolve(taskDir)), path.resolve(tempRoot), 'temporary directory stays under the designated root');
  await rm(taskDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
