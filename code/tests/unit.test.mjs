import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const core = require('../frontend/js/pure-core.js');
const registrySource = await readFile(new URL('../frontend/js/core-registry.js', import.meta.url), 'utf8');
const example = await readFile(new URL('../frontend/examples/shortcuts.example.json', import.meta.url), 'utf8');
const doc = items => JSON.stringify({ schemaVersion: 1, type: 'shortcuts', items });
const shortcut = (url = 'https://example.com/', title = 'Example') => ({ type: 'shortcut', title, url });
const folder = (title, items = []) => ({ type: 'folder', title, items });

test('fresh configuration has no shortcuts and shows the first-run guide', () => {
  const c = core.defaultConfig();
  assert.deepEqual(c.shortcuts.items, []);
  assert.equal(c.welcomeDismissed, false);
  assert.deepEqual(core.sanitizeItems(null), []);
});
test('sanitizeConfig normalizes welcomeDismissed to a boolean', () => {
  for (const value of [true, false, null, undefined, 0, 1, '', 'true', {}, []]) {
    const c = core.defaultConfig(); c.welcomeDismissed = value;
    assert.equal(core.sanitizeConfig(c).welcomeDismissed, value === true);
  }
});

for (const [input, expected] of [
  ['https://platform.deepseek.com/usage', 'deepseek.com'],
  ['console.cloud.tencent.com', 'tencent.com'], ['news.sina.com.cn', 'sina.com.cn'],
  ['developer.mozilla.org', 'mozilla.org'], ['localhost', 'localhost'],
  ['127.0.0.1', '127.0.0.1'], ['[::1]', '[::1]'],
]) {
  test(`rootDomainOf resolves ${input}`, () => assert.equal(core.rootDomainOf(input), expected));
}

test('empty favicon template is valid and produces no request URL', () => {
  assert.equal(core.validateFaviconTemplate(''), null);
  assert.equal(core.buildFaviconTemplateUrl('', 'https://example.com/'), null);
});
test('favicon templates encode host and full URL placeholders over HTTP(S)', () => {
  const pageUrl = 'https://[2606:4700:4700::1111]:8443/你好?q=a&next=b#片段';
  for (const template of ['https://icons.example/{host}?size=64', 'http://icons.example/?url={url}', 'https://icons.example/?host={host}&url={url}&again={host}']) {
    assert.equal(core.validateFaviconTemplate(template), null);
    const built = core.buildFaviconTemplateUrl(template, pageUrl);
    assert.equal(built, template.replaceAll('{host}', encodeURIComponent('[2606:4700:4700::1111]')).replaceAll('{url}', encodeURIComponent(pageUrl)));
    assert.equal(core.validateUrl(built), null);
    const parsed = new URL(built);
    if (template.includes('{url}')) assert.equal(parsed.searchParams.get('url'), pageUrl);
    assert.equal(parsed.hash, '');
  }
});
for (const template of [
  'https://icons.example/favicon.png', 'javascript:alert("{host}")', 'data:image/png,{url}',
  'https://user:password@icons.example/{host}', 'https://icons.example/{host}\n',
  'https://icons.example/{url}\u0000', 'https://icons.example/{host}\u007f',
  'https://icons.example/{host}?padding=' + 'x'.repeat(512),
]) {
  test(`favicon template rejects ${JSON.stringify(template.slice(0, 85))}`, () => {
    assert.ok(core.validateFaviconTemplate(template));
    assert.equal(core.buildFaviconTemplateUrl(template, 'https://example.com/'), null);
  });
}
test('sanitizeConfig supplies favicon defaults for older and invalid configurations', () => {
  for (const values of [{}, { thirdPartyFavicon: 'invalid', customFaviconTemplate: 'javascript:{host}', originFetch: 'true', brandIcons: null }]) {
    const c = core.defaultConfig();
    for (const key of ['thirdPartyFavicon', 'customFaviconTemplate', 'originFetch', 'brandIcons']) delete c.shortcuts[key];
    Object.assign(c.shortcuts, values);
    const out = core.sanitizeConfig(c).shortcuts;
    assert.equal(out.thirdPartyFavicon, 'faviconim');
    assert.equal(out.customFaviconTemplate, '');
    assert.equal(out.originFetch, false);
    assert.equal(out.brandIcons, true);
  }
});
test('sanitizeConfig preserves supported favicon choices and explicit feature switches', () => {
  for (const thirdPartyFavicon of ['iowen', 'custom']) {
    const c = core.defaultConfig(), template = 'https://icons.example/?host={host}&url={url}';
    Object.assign(c.shortcuts, { thirdPartyFavicon, customFaviconTemplate: template, originFetch: true, brandIcons: false });
    const before = structuredClone(c), out = core.sanitizeConfig(c).shortcuts;
    assert.equal(out.thirdPartyFavicon, thirdPartyFavicon);
    assert.equal(out.customFaviconTemplate, template);
    assert.equal(out.originFetch, true);
    assert.equal(out.brandIcons, false);
    assert.deepEqual(c, before);
  }
});

for (const url of ['http://example.com/', 'https://example.com/你好?q=a%26b#片段', 'https://[::1]:8443/']) {
  test(`validateUrl accepts ${url}`, () => assert.equal(core.validateUrl(url), null));
}
for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'file:///C:/x', 'chrome://settings', 'https://user:password@example.com', 'https://example.com/\nfoo', 'https://example.com/\u007f', 'https://example.com/' + 'a'.repeat(4096), 'https://', 'http://?q=x', '']) {
  test(`validateUrl rejects ${JSON.stringify(url.slice(0, 80))}`, () => assert.ok(core.validateUrl(url)));
}
test('wallpaper URLs reject SVG extensions regardless of case, query, fragment or escaped suffix', () => {
  for (const url of ['https://example.com/a.svg', 'https://example.com/A.SvG?download=1#x', 'https://example.com/a.%73vg?q=x']) assert.ok(core.validateWallpaperUrl(url));
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp']) assert.equal(core.validateWallpaperUrl(`https://example.com/a.${ext}?v=1`), null);
});
test('private host detection covers IPv4 ranges, IPv6, local names and public boundaries', () => {
  for (const host of ['localhost', 'sub.localhost', '127.0.0.1', '127.10.3.4', '10.2.3.4', '172.16.0.1', '172.31.255.254', '192.168.1.1', '[::1]', '[fc00::1]', '[::ffff:127.0.0.1]', 'printer.local']) assert.equal(core.isPrivateHost(`http://${host}/`), true, host);
  for (const host of ['example.com', 'github.com', '8.8.8.8', '172.15.255.255', '172.32.0.1', '192.169.0.1', '[2606:4700:4700::1111]']) assert.equal(core.isPrivateHost(`https://${host}/`), false, host);
});
test('credential query parameters are reported without blocking normal URLs', () => {
  for (const name of ['token', 'api_key', 'password', 'secret', 'auth', 'session', 'jwt', 'access_token', 'API_KEY']) assert.deepEqual(core.detectSuspiciousQuery(`https://example.com/?${name}=example`), [name]);
  assert.deepEqual(core.detectSuspiciousQuery('https://example.com/?q=react&page=1#token=fragment'), []);
});

for (const [input, kind, engine, query, prefix] of [
  ['gh react', 'search', 'github', 'react', true], ['b 汇编语言', 'search', 'bilibili', '汇编语言', true],
  ['https://github.com', 'url'], ['github.com', 'url'], ['TypeScript 教程', 'search', 'bing', 'TypeScript 教程', false],
  ['gh', 'search', 'bing', 'gh', false], ['', 'empty'], ['node.js', 'search', 'bing', 'node.js', false],
]) {
  test(`routeInput ${JSON.stringify(input)}`, () => {
    const c = core.defaultConfig(), r = core.routeInput(input, c.engines, c.defaultEngineId);
    assert.equal(r.kind, kind);
    if (engine) { assert.equal(r.engine.id, engine); assert.equal(r.query, query); assert.equal(r.viaPrefix, prefix); }
    if (kind === 'url') assert.equal(r.url, 'https://github.com');
  });
}
test('search encoding preserves Chinese and special characters as one query value', () => {
  const query = '汇编语言 C++ & a=b?/#% 😀';
  const result = core.buildSearchUrl('https://example.com/search?q={query}&from=local', query);
  assert.equal(new URL(result).searchParams.get('q'), query);
  assert.equal(new URL(result).searchParams.get('from'), 'local');
  assert.equal(new URL(result).hash, '');
  assert.equal(core.templateError('https://example.com/?q={query}'), null);
  for (const tpl of ['https://{query}.example.com/', 'https://example.com/search', 'javascript:{query}', 'https://user:pw@example.com/?q={query}']) {
    assert.ok(core.templateError(tpl)); assert.equal(core.buildSearchUrl(tpl, query), null);
  }
});

test('real shortcuts example imports and exports in the original root/folder order', () => {
  const parsed = core.parseImport(example);
  assert.equal(parsed.fatal, undefined); assert.deepEqual(parsed.errors, []); assert.deepEqual(parsed.warnings, []);
  const imported = core.applyPlan(core.planImport(parsed.entries, [], 'merge'), []);
  const exported = core.exportShortcuts(imported);
  assert.deepEqual(exported.items.map(i => i.title), ['GitHub', 'AI 工具', 'bilibili.com']);
  assert.deepEqual(exported.items[1].items.map(i => i.title), ['ChatGPT', 'DeepSeek']);
  const again = core.parseImport(JSON.stringify(exported));
  assert.deepEqual(again.errors, []);
  assert.deepEqual(core.exportShortcuts(core.applyPlan(core.planImport(again.entries, [], 'overwrite'), [])), exported);
});
test('shortcut import rejects unknown fields at every object boundary', () => {
  assert.ok(core.parseImport(JSON.stringify({ schemaVersion: 1, type: 'shortcuts', items: [], extra: 1 })).fatal);
  for (const item of [{ ...shortcut(), extra: 1 }, { ...folder('Work'), extra: 1 }, folder('Work', [{ ...shortcut(), extra: 1 }])]) {
    const result = core.parseImport(doc([item])); assert.ok(result.errors.some(e => e.ptr.endsWith('/extra'))); assert.deepEqual(result.entries, []);
  }
});
test('shortcut import rejects nested folders and control characters in titles', () => {
  for (const item of [folder('Top', [folder('Nested')]), shortcut('https://example.com', 'bad\nname'), folder('bad\u0000title')]) {
    const result = core.parseImport(doc([item])); assert.ok(result.errors.length); assert.deepEqual(result.entries, []);
  }
});
test('shortcut import rejects unknown schemas, prototype pollution and payload over 2 MiB', () => {
  for (const schemaVersion of [0, 2, '1', null]) assert.ok(core.parseImport(JSON.stringify({ schemaVersion, type: 'shortcuts', items: [] })).fatal);
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    assert.ok(core.parseImport(`{"schemaVersion":1,"type":"shortcuts","items":[{"type":"shortcut","url":"https://example.com","${key}":{}}]}`).fatal);
  }
  assert.equal({}.polluted, undefined);
  assert.ok(core.parseImport(' '.repeat(2 * 1024 * 1024 + 1)).fatal);
});
test('shortcut import accepts maximum counts and rejects 5001 URLs or 501 folders', () => {
  const urls = Array.from({ length: 5000 }, (_, i) => shortcut(`https://example.com/${i}`));
  assert.equal(core.parseImport(doc(urls)).errors.length, 0);
  assert.ok(core.parseImport(doc([...urls, shortcut()])).fatal);
  const folders = Array.from({ length: 500 }, (_, i) => folder(`Folder ${i}`));
  assert.equal(core.parseImport(doc(folders)).errors.length, 0);
  assert.ok(core.parseImport(doc([...folders, folder('extra')])).fatal);
});
test('shortcut credentials generate non-blocking warnings with JSON pointers', () => {
  const result = core.parseImport(doc([shortcut('https://example.com/?token=example')]));
  assert.equal(result.errors.length, 0); assert.equal(result.entries.length, 1);
  assert.deepEqual(result.warnings, [{ ptr: '/items/0/url', params: ['token'] }]);
});
test('merge deduplicates within scope while preserving path case, query and hash', () => {
  const current = core.applyPlan(core.planImport(core.parseImport(doc([shortcut('https://EXAMPLE.com/Path?q=1#A'), folder('Work', [shortcut()])])).entries, [], 'overwrite'), []);
  const before = structuredClone(current);
  const entries = core.parseImport(doc([
    shortcut('https://example.com/Path?q=1#A'), shortcut('https://example.com/path?q=1#A'),
    shortcut('https://example.com/Path?q=2#A'), shortcut('https://example.com/Path?q=1#B'),
    folder('Work', [shortcut(), shortcut('https://example.com/Path?q=1#A')]), folder('work', [shortcut()]),
  ])).entries;
  const plan = core.planImport(entries, current, 'merge'), out = core.applyPlan(plan, current);
  assert.equal(plan.dupCount, 2); assert.equal(plan.newCount, 5);
  assert.deepEqual(current, before, 'planning/applying does not mutate original state');
  assert.equal(out.filter(x => x.type === 'shortcut').length, 4);
  assert.deepEqual(out.filter(x => x.type === 'folder').map(x => [x.title, x.items.length]), [['Work', 2], ['work', 1]]);
});
test('overwrite fully replaces shortcuts and respects imported order', () => {
  const c = [{ id: 'existing', ...shortcut('https://existing.example.com', 'Existing') }], before = structuredClone(c);
  const entries = core.parseImport(doc([shortcut('https://new.example.com', 'New'), folder('Empty')])).entries;
  const out = core.applyPlan(core.planImport(entries, c, 'overwrite'), c);
  assert.deepEqual(out.map(x => x.title), ['New', 'Empty']); assert.deepEqual(c, before);
});

test('mergeConfig and sanitizeConfig preserve explicit null interactions and engine prefixes', () => {
  const raw = core.defaultConfig(); raw.interactions.blankRightClick = null; raw.interactions.keySettings = null; raw.engines[1].prefix = null;
  for (const result of [core.mergeConfig(core.defaultConfig(), raw), core.sanitizeConfig(raw)]) {
    assert.equal(result.interactions.blankRightClick, null); assert.equal(result.interactions.keySettings, null); assert.equal(result.engines[1].prefix, null);
  }
});
test('unknown action IDs survive configuration cleaning and are reported as conflicts', () => {
  const c = core.defaultConfig(); c.interactions.blankRightClick = 'custom.missing';
  const out = core.sanitizeConfig(c);
  assert.equal(out.interactions.blankRightClick, 'custom.missing');
  assert.deepEqual(core.detectInteractionConflicts(out.interactions).unknown, [{ key: 'blankRightClick', actionId: 'custom.missing' }]);
  assert.ok(core.detectInteractionConflicts(out.interactions).duplicates.some(x => x.actionId === 'settings.open'));
});
test('future config versions are refused without changing the source envelope', () => {
  const envelope = { schemaVersion: 99, revision: 14, config: core.defaultConfig() }, before = structuredClone(envelope);
  assert.deepEqual(core.migrateEnvelope(envelope), { ok: false, futureVersion: 99 }); assert.deepEqual(envelope, before);
});
test('full backups strip secret extension keys and round-trip valid raster assets', () => {
  const c = core.defaultConfig(); c.extensions = { demo: { token: 'fixture', api_key: 'fixture', password: 'fixture', nested: { secret: 'fixture', safe: true }, title: 'Example' } };
  const assets = { wallpaper: { mime: 'image/png', data: 'iVBORw0KGgo=' }, 'icon-abcd': { mime: 'image/webp', data: 'UklGRg==' } };
  const backup = core.buildFullBackup(c, assets);
  assert.equal(backup.includesAssets, true);
  assert.deepEqual(backup.config.extensions, { demo: { nested: { safe: true }, title: 'Example' } });
  const parsed = core.parseFullBackup(JSON.stringify(backup));
  assert.equal(parsed.ok, true); assert.equal(parsed.assetCount, 2); assert.deepEqual(parsed.assets, assets);
  assert.deepEqual(parsed.config, core.sanitizeConfig(backup.config));
  assert.equal(c.extensions.demo.token, 'fixture', 'export does not mutate live config');
});
test('full backup rejects transient blob URLs and SVG assets on import', () => {
  const c = core.defaultConfig(); c.extensions = { image: 'blob:https://example.com/temporary' };
  assert.throws(() => core.buildFullBackup(c), /Blob/);
  assert.equal(core.parseFullBackup(JSON.stringify({ schemaVersion: 1, type: 'startpage-config', config: c })).ok, false);
  const unsafe = core.buildFullBackup(core.defaultConfig(), { wallpaper: { mime: 'image/svg+xml', data: 'PHN2Zy8+' } });
  assert.equal(core.parseFullBackup(JSON.stringify(unsafe)).ok, false);
});

function newRegistry(extra = {}) {
  const context = vm.createContext({ URL, AbortController, AbortSignal, validateUrl: core.validateUrl, ...extra });
  vm.runInContext(registrySource + '\nglobalThis.registry = StartpageCore;', context);
  return { context, registry: context.registry };
}

test('hexToRgb decodes mixed case and falls back for invalid colors', () => {
  assert.deepEqual(core.hexToRgb('#Ff800A'), { r: 255, g: 128, b: 10 });
  assert.deepEqual(core.hexToRgb('#000000'), { r: 0, g: 0, b: 0 });
  for (const value of ['#fff', 'ffffff', '#gg0000', null, 123]) assert.deepEqual(core.hexToRgb(value), { r: 17, g: 19, b: 22 });
});

test('rgbToHex clamps and rounds channels and emits lowercase six-digit colors', () => {
  assert.equal(core.rgbToHex(-10, 128, 300), '#0080ff');
  assert.equal(core.rgbToHex(255, 171, 205), '#ffabcd');
  assert.equal(core.rgbToHex(0, 0, 0), '#000000');
  assert.equal(core.rgbToHex(0.49, 15.5, 254.6), '#0010ff');
  assert.equal(core.rgbToHex('255', undefined, NaN), '#ff0000');
  assert.deepEqual(core.hexToRgb(core.rgbToHex(17, 19, 22)), { r: 17, g: 19, b: 22 });
});

test('contrastStrokeForHex chooses dark strokes for bright colors and white for dark colors', () => {
  for (const hex of ['#ffffff', '#ffff00', '#00ff00']) assert.equal(core.contrastStrokeForHex(hex), '#111316');
  for (const hex of ['#000000', '#111316', '#0000ff']) assert.equal(core.contrastStrokeForHex(hex), '#ffffff');
});

test('resolveGridPositions reserves valid cells before filling gaps without mutation', () => {
  const items = [{ id: 'a' }, { id: 'b', pos: { col: 0, row: 0 } }, { id: 'c', pos: { col: 2, row: 3 } }];
  const before = structuredClone(items);
  assert.deepEqual(core.resolveGridPositions(items, 4), { cols: 4, rows: 4, map: { a: { col: 1, row: 0 }, b: { col: 0, row: 0 }, c: { col: 2, row: 3 } } });
  assert.deepEqual(items, before);
  assert.deepEqual(core.resolveGridPositions([], 4), { cols: 4, rows: 1, map: {} });
});

test('resolveGridPositions deterministically resolves collisions and column shrink', () => {
  const items = [{ id: 'a', pos: { col: 5, row: 0 } }, { id: 'b', pos: { col: 4, row: 0 } }, { id: 'c', pos: { col: 5, row: 0 } }, { id: 'd' }];
  const before = structuredClone(items);
  assert.deepEqual(core.resolveGridPositions(items, 6).map, { a: { col: 5, row: 0 }, b: { col: 4, row: 0 }, c: { col: 0, row: 0 }, d: { col: 1, row: 0 } });
  const shrunk = { cols: 2, rows: 2, map: { a: { col: 1, row: 0 }, b: { col: 0, row: 0 }, c: { col: 0, row: 1 }, d: { col: 1, row: 1 } } };
  assert.deepEqual(core.resolveGridPositions(items, 2), shrunk);
  assert.deepEqual(core.resolveGridPositions(items, 2), shrunk);
  assert.deepEqual(items, before);
});

test('placeItemInGrid moves into empty cells and materializes sibling positions immutably', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c', pos: { col: 2, row: 1, x: 0.3, y: 0.4 } }], before = structuredClone(items);
  const moved = core.placeItemInGrid(items, 'a', 3, 2, 4);
  assert.deepEqual(moved.map(item => item.pos), [{ col: 3, row: 2 }, { col: 1, row: 0 }, { col: 2, row: 1, x: 0.3, y: 0.4 }]);
  assert.deepEqual(items, before);
  moved[2].pos.x = 0.9; assert.deepEqual(items, before);
});

test('placeItemInGrid swaps occupied cells and clamps the target to grid bounds', () => {
  const items = [{ id: 'a', pos: { col: 2, row: 1 } }, { id: 'b' }, { id: 'c' }], before = structuredClone(items);
  assert.deepEqual(core.placeItemInGrid(items, 'a', 0, 0, 4).map(item => item.pos), [{ col: 0, row: 0 }, { col: 2, row: 1 }, { col: 1, row: 0 }]);
  assert.deepEqual(core.placeItemInGrid(items, 'a', 100, -3, 4)[0].pos, { col: 3, row: 0 });
  assert.deepEqual(core.placeItemInGrid(items, 'missing', 0, 0, 4), items);
  assert.deepEqual(items, before);
});

test('resolveFreePositions seeds from resolved grid cells and clamps normalized coordinates', () => {
  const items = [{ id: 'a', pos: { col: 1, row: 1 } }, { id: 'b' }, { id: 'c', pos: { x: -1, y: 2 } }, { id: 'd', pos: { x: 0.3, y: 0.7 } }], before = structuredClone(items);
  assert.deepEqual(core.resolveFreePositions(items, 2).map, { a: { x: 0.75, y: 0.5 }, b: { x: 0.25, y: 1 / 6 }, c: { x: 0.06, y: 0.94 }, d: { x: 0.3, y: 0.7 } });
  assert.deepEqual(items, before);
});

test('placeItemFree clamps, rounds and materializes siblings without mutating input', () => {
  const items = [{ id: 'a', pos: { col: 1, row: 1 } }, { id: 'b' }], before = structuredClone(items);
  const moved = core.placeItemFree(items, 'a', -1, 2, 2);
  assert.deepEqual(moved.map(item => item.pos), [{ col: 1, row: 1, x: 0.06, y: 0.94 }, { x: 0.25, y: 1 / 6 }]);
  assert.deepEqual(core.placeItemFree(items, 'a', 0.123456, 0.654321, 2)[0].pos, { col: 1, row: 1, x: 0.1235, y: 0.6543 });
  moved[0].pos.col = 0; assert.deepEqual(items, before);
});

test('tidyPositions strips root placement while preserving item content and input', () => {
  const items = [{ id: 'a', ...shortcut(), pos: { col: 2, row: 4, x: 0.3, y: 0.7 } }, { id: 'f', ...folder('Work', [shortcut()]), pos: { x: 0.4, y: 0.6 } }, { id: 'b', ...shortcut() }];
  const before = structuredClone(items), out = core.tidyPositions(items);
  assert.deepEqual(out, items.map(({ pos, ...item }) => item));
  assert.equal(out.every(item => !Object.hasOwn(item, 'pos')), true);
  out[1].items[0].title = 'Changed'; assert.deepEqual(items, before);
  assert.deepEqual(core.tidyPositions([]), []);
});

test('sanitizeConfig preserves supported placement and label settings and normalizes hex case', () => {
  for (const placement of ['auto', 'grid', 'free']) for (const labelStroke of ['none', 'auto', 'dark', 'light']) {
    const c = core.defaultConfig();
    const values = { placement, showGrid: false, labelColorMode: 'custom', labelColor: '#FF800A', labelBold: true, labelStroke, labelShadow: true };
    Object.assign(c.shortcuts, values);
    const before = structuredClone(c), out = core.sanitizeConfig(c).shortcuts;
    for (const [key, value] of Object.entries({ ...values, labelColor: '#ff800a' })) assert.equal(out[key], value, key);
    assert.deepEqual(c, before);
  }
});

test('sanitizeConfig defaults unsupported placement and label values', () => {
  const c = core.defaultConfig();
  Object.assign(c.shortcuts, { placement: 'invalid', showGrid: null, labelColorMode: 'white', labelColor: '#fff', labelBold: 'true', labelStroke: 'invalid', labelShadow: 1 });
  const out = core.sanitizeConfig(c).shortcuts;
  for (const [key, value] of Object.entries({ placement: 'auto', showGrid: true, labelColorMode: 'auto', labelColor: '#111316', labelBold: false, labelStroke: 'none', labelShadow: false })) assert.equal(out[key], value, key);
});

test('sanitizeConfig preserves root positions, strips folder-child positions and cleans invalid coordinates', () => {
  const c = core.defaultConfig();
  c.shortcuts.items = [{ id: 'a', ...shortcut(), pos: { col: 3, row: 7, x: 0.25, y: 0.75 } }, { id: 'f', ...folder('Work', [{ id: 'child', ...shortcut(), pos: { col: 1, row: 2, x: 0.3, y: 0.6 } }]), pos: { col: 1, row: 2 } }, { id: 'b', ...shortcut(), pos: { col: -1, row: 100, x: -2, y: 2, extra: true } }];
  const before = structuredClone(c), out = core.sanitizeConfig(c).shortcuts.items;
  assert.deepEqual(out[0].pos, { col: 3, row: 7, x: 0.25, y: 0.75 });
  assert.deepEqual(out[1].pos, { col: 1, row: 2 });
  assert.equal(Object.hasOwn(out[1].items[0], 'pos'), false);
  assert.deepEqual(out[2].pos, { x: 0.04, y: 0.96 });
  assert.deepEqual(c, before);
});

test('exportShortcuts never emits root, folder or child placement metadata', () => {
  const items = [{ id: 'a', ...shortcut(), pos: { col: 1, row: 2 } }, { id: 'f', ...folder('Work', [{ ...shortcut(), pos: { x: 0.3, y: 0.7 } }]), pos: { x: 0.2, y: 0.8 } }], before = structuredClone(items);
  const exported = core.exportShortcuts(items);
  assert.deepEqual(exported, { schemaVersion: 1, type: 'shortcuts', items: [shortcut(), folder('Work', [shortcut()])] });
  assert.equal(JSON.stringify(exported).includes('"pos"'), false);
  assert.deepEqual(core.parseImport(JSON.stringify(exported)).errors, []);
  assert.deepEqual(items, before);
});
test('StartpageCore validates definitions, registers all provider kinds and rejects duplicates', () => {
  const { registry: r } = newRegistry();
  assert.throws(() => r.registerWidget({ id: 'w1', version: 0, defaultConfig: {}, validate() {}, load() {} }), /version/);
  assert.throws(() => r.registerAction({ id: '__bad id', validate() {}, run() {} }), /id/);
  assert.throws(() => r.registerAction({ id: 'action.missing' }), /validate/);
  assert.throws(() => r.registerSearchProvider({ id: 'search.invalid', mode: 'other' }), /mode/);
  const w = r.registerWidget({ id: 'widget.test', version: 1, defaultConfig: {}, validate: x => x, load() {} });
  assert.ok(Object.isFrozen(w)); assert.equal(r.getWidget(w.id), w); assert.equal(r.listWidgets().length, 1);
  assert.throws(() => r.registerWidget(w), /重复/);
  r.registerSearchProvider({ id: 'search.redirect', mode: 'redirect', buildUrl: q => 'https://example.com/?q=' + encodeURIComponent(q) });
  r.registerSearchProvider({ id: 'search.local', mode: 'local', search: () => [] });
  assert.equal(r.listSearchProviders('redirect').length, 1); assert.equal(r.listSearchProviders().length, 2);
  assert.throws(() => r.registerSearchProvider(r.getSearchProvider('search.local')), /重复/);
  r.registerDataProvider({ id: 'data.test', query: () => [1] }); assert.equal(r.listDataProviders().length, 1);
  assert.equal(r.unregisterDataProvider('data.test'), true); assert.equal(r.unregisterWidget(w.id), true);
  assert.equal(r.unregisterSearchProvider('search.local'), true);
});
test('registry actions validate parameters and skip an aborted AbortSignal', () => {
  const { registry: r } = newRegistry(); let calls = 0;
  r.registerAction({ id: 'action.test', validate(value) { assert.equal(typeof value, 'number'); return value + 1; }, run(value) { calls++; return value; } });
  assert.equal(r.hasAction('action.test'), true); assert.equal(r.runAction('action.test', 4, {}), 5);
  const controller = new AbortController(); controller.abort();
  assert.equal(r.runAction('action.test', 4, { signal: controller.signal }), false); assert.equal(calls, 1);
  assert.equal(r.runAction('missing'), false); assert.throws(() => r.registerAction(r.getAction('action.test')), /重复/);
  assert.equal(r.unregisterAction('action.test'), true);
});
test('countdown runnable example registers disabled and renders validated content safely', async () => {
  const document = { createElement: tagName => ({ tagName, textContent: '', children: [], append(...nodes) { this.children.push(...nodes); } }) };
  const { context, registry: r } = newRegistry({ document });
  vm.runInContext(await readFile(new URL('../frontend/examples/countdown-widget.js', import.meta.url), 'utf8'), context);
  const widget = r.getWidget('example.countdown'); assert.equal(widget.enabled, false);
  assert.throws(() => widget.validate({ date: 'invalid' }), /date/);
  const config = widget.validate({ date: '2030-01-01', title: '<img>\nGoal', enabled: true });
  assert.equal(config.title, '<img>Goal');
  const { default: render } = await widget.load(); const element = render({ config });
  assert.equal(element.tagName, 'section'); assert.equal(element.children[0].textContent, '<img>Goal'); assert.match(element.children[1].textContent, /^\d+ 天$/);
  assert.throws(() => vm.runInContext('StartpageCore.registerWidget(StartpageCore.getWidget("example.countdown"))', context), /重复/);
});
test('GitHub API runnable example is opt-in, encodes input, filters unsafe results and cancels', async () => {
  let calls = 0, requested;
  const fetch = async (url, options) => {
    calls++; requested = { url, options }; options.signal.throwIfAborted();
    if (new URL(url).searchParams.get('q') === 'cancel') return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
    return { ok: true, status: 200, json: async () => ({ items: [{ id: 1, full_name: 'owner/repo\u0000', html_url: 'https://github.com/owner/repo', description: 'Hello\nworld' }, { id: 2, html_url: 'javascript:alert(1)' }, { id: 3, html_url: 'https://evil.example/repo' }] }) };
  };
  const { context, registry: r } = newRegistry({ fetch });
  vm.runInContext(await readFile(new URL('../frontend/examples/github-api-search.js', import.meta.url), 'utf8'), context);
  const provider = r.getSearchProvider('example.github-api'); assert.equal(provider.enabled, false); assert.equal(calls, 0);
  assert.equal((await provider.search('')).length, 0); assert.equal(calls, 0);
  const results = await provider.search('中文 & C++'); assert.equal(results.length, 1); assert.equal(results[0].title, 'owner/repo ');
  assert.equal(new URL(requested.url).searchParams.get('q'), '中文 & C++'); assert.equal(requested.options.credentials, 'omit');
  assert.equal(requested.options.referrerPolicy, 'no-referrer');
  const aborted = new AbortController(); aborted.abort(); await assert.rejects(provider.search('react', { signal: aborted.signal }), { name: 'AbortError' });
  const controller = new AbortController(), pending = provider.search('cancel', { signal: controller.signal }); controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});
