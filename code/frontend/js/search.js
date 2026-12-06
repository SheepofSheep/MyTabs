'use strict';

/* ════════════ 9. 搜索：路由、路线行、建议 ════════════ */
let manualEngineId = null, lastRoute = { kind: 'empty' };
const sug = { open: false, items: [], active: -1 };
const currentEngine = () => { const c = cfg(); return c.engines.find(e => e.id === manualEngineId && e.enabled) || c.engines.find(e => e.id === c.defaultEngineId) || c.engines[0]; };
function renderSearchChrome() {
  const form = $('#search-form');
  if (!form) return;
  const c = cfg(), s = c.search, a = c.appearance, root = document.documentElement;
  root.style.setProperty('--search-w', s.width + 'px');
  root.style.setProperty('--search-radius', s.radius + 'px');
  root.style.setProperty('--search-opacity', String((s.opacity ?? 100) / 100));
  const defaultPlaceholder = defaultConfig().search.placeholder;
  $('#q').placeholder = s.placeholder === defaultPlaceholder ? t('search.placeholder') : s.placeholder;
  const eng = currentEngine(), btn = $('#engine-btn'), sep = $('#engine-sep');
  const display = s.engineDisplay || (s.showEngine ? 'full' : 'off');
  const showEng = display !== 'off' && s.showEngine !== false;
  form.dataset.engineDisplay = showEng ? display : 'off';
  btn.hidden = !showEng;
  if (sep) sep.hidden = !showEng;
  $('#engine-glyph').replaceChildren(engineMark(eng, 18));
  $('#engine-name').textContent = eng.name;
  btn.setAttribute('aria-label', t('search.engineAria', { name: eng.name }));
  btn.title = t('search.engineTitle', { name: eng.name });

  /* 设置入口：融入搜索栏 / 右下悬浮 / 隐藏关闭（搜索栏隐藏时，融入模式自动退回右下悬浮防锁死） */
  const entry = a.settingsEntry || 'search';
  const inSearch = entry === 'search' && s.show;
  const inCorner = entry === 'corner' || (entry === 'search' && !s.show);
  const searchSettings = $('#search-settings-btn');
  if (searchSettings) searchSettings.hidden = !inSearch;
  $('#edge-settings').hidden = !inCorner;
  $('#go-btn').hidden = s.showGo === false;
  updateRoute();
}
function routeText(r) {
  if (r.kind === 'url') {
    let path = '';
    try { const u = new URL(r.url); path = u.pathname + u.search + u.hash; if (path === '/') path = ''; } catch (e) { path = ''; }
    return { main: t('search.routeDirect', { host: r.host }), meta: path };
  }
  if (r.error) return { main: t('search.routeError', { engine: r.engine.name, error: r.error }), meta: '' };
  return {
    main: t('search.routeSearch', { engine: r.engine.name, query: r.query }),
    meta: r.viaPrefix ? t('search.routePrefix', { prefix: r.engine.prefix }) : '',
  };
}
function updateRoute() {
  const input = $('#q');
  if (!input) return;
  const c = cfg(), raw = input.value;
  $('#clear-btn').hidden = !raw;
  const r = routeInput(raw, c.engines, c.defaultEngineId, manualEngineId);
  r.mode = r.kind === 'search' ? r.engine.openMode : c.search.openMode;
  if (r.kind === 'search' && !buildSearchUrl(r.engine.searchUrl, r.query)) r.error = t('search.invalidEngine');
  lastRoute = r;
  const go = $('#go-btn');
  go.dataset.ready = r.kind !== 'empty' && !r.error ? 'true' : 'false';
  if (go.dataset.icon !== MODE_ARROW[r.mode]) { go.dataset.icon = MODE_ARROW[r.mode]; go.replaceChildren(icon(MODE_ARROW[r.mode], 20)); }
  go.setAttribute('aria-label', r.kind === 'url' ? t('search.submitUrl', { mode: modeLabel(r.mode) }) : t('search.submitSearch', { mode: modeLabel(r.mode) }));
  if (sug.open && document.activeElement === input) renderSuggest(r, raw); else hideSuggest();
}
function matchShortcuts(q) {
  const hit = s => s.title.toLowerCase().includes(q) || s.url.toLowerCase().includes(q), out = [];
  for (const it of cfg().shortcuts.items) {
    if (it.type === 'folder') {
      if (it.title.toLowerCase().includes(q)) out.push({ kind: 'folder', item: it, scope: null });
      for (const s of it.items) if (hit(s, q)) out.push({ kind: 'shortcut', item: s, scope: it.title });
    } else if (hit(it, q)) out.push({ kind: 'shortcut', item: it, scope: null });
  }
  return out.slice(0, 8);
}
function renderSuggest(r, raw) {
  const box = $('#suggest'), input = $('#q'), rows = [];
  if (r.kind !== 'empty') rows.push({ type: 'route', id: 'sug-route', route: r });
  const q = raw.trim().toLowerCase();
  if (q) for (const m of matchShortcuts(q)) rows.push(Object.assign({ type: m.kind, id: 'sug-' + rows.length }, m));
  if (sug.active >= rows.length) sug.active = -1;
  sug.items = rows;
  if (!rows.length) { hideSuggest(); return; }
  const frag = document.createDocumentFragment();
  rows.forEach((row, i) => frag.append(suggestRow(row, i, r)));
  box.replaceChildren(frag);
  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  setActive(sug.active);
}
function suggestRow(row, i, r) {
  const base = { role: 'option', id: row.id, 'aria-selected': 'false', 'data-i': i };
  if (row.type === 'route') {
    const rt = routeText(row.route);
    return h('div', Object.assign({ class: 'opt opt--route' }, base),
      h('span', { class: 'opt__arrow' }, icon(MODE_ARROW[r.mode], 18)),
      h('span', { class: 'opt__text' }, rt.main),
      h('span', { class: 'opt__meta' }, rt.meta),
      h('span', { class: 'opt__mode' }, modeLabel(r.mode)));
  }
  if (row.type === 'folder') {
    return h('div', Object.assign({ class: 'opt' }, base),
      h('span', { class: 'opt__arrow' }, icon('folder', 18)),
      h('span', { class: 'opt__text' }, t('search.openFolder', { title: row.item.title })),
      h('span', { class: 'opt__meta' }, t('search.folderCount', { n: row.item.items.length })),
      h('span', { class: 'opt__mode' }, t('nav.shortcuts')));
  }
  const mode = row.item.openMode || cfg().shortcuts.openMode;
  return h('div', Object.assign({ class: 'opt' }, base),
    avatar(row.item, 'avatar--sm'),
    h('span', { class: 'opt__text' }, row.item.title),
    h('span', { class: 'opt__meta' }, (row.scope ? row.scope + ' · ' : '') + hostOf(row.item.url)),
    h('span', { class: 'opt__mode' }, icon(MODE_ARROW[mode], 16)));
}
function setActive(i) {
  sug.active = i;
  const box = $('#suggest'), opts = $$('.opt', box);
  opts.forEach((el, j) => el.setAttribute('aria-selected', String(j === i)));
  $('#q').setAttribute('aria-activedescendant', i >= 0 && sug.items[i] ? sug.items[i].id : '');
  if (i >= 0 && opts[i]) opts[i].scrollIntoView({ block: 'nearest' });
}
function hideSuggest() {
  sug.open = false; sug.active = -1; sug.items = [];
  const box = $('#suggest');
  if (!box) return;
  box.hidden = true; box.replaceChildren();
  $('#q').setAttribute('aria-expanded', 'false');
  $('#q').setAttribute('aria-activedescendant', '');
}
function activate(row) {
  hideSuggest();
  if (row.type === 'route') executeRoute(row.route);
  else if (row.type === 'folder') openBoard(row.item.id);
  else openUrl(row.item.url, row.item.openMode || cfg().shortcuts.openMode);
}
function executeRoute(r) {
  if (r.kind === 'url') { openUrl(r.url, r.mode); return; }
  if (r.kind !== 'search') return;
  const url = buildSearchUrl(r.engine.searchUrl, r.query);
  if (!url) { notify(t('search.invalidEngineToast'), 'error'); return; }
  openUrl(url, r.engine.openMode);
}
/* 统一通过 Platform.openUrl 导航：扩展支持真实后台标签页，Web 预览按能力降级并提示 */
function openUrl(url, mode) {
  const res = Platform.openUrl(url, mode);
  if (!res.ok) { notify(t('search.urlInvalid', { err: res.error }), 'error'); return; }
  if (res.degraded === 'background') notify(t('search.bgFallback'));
  else if (res.degraded === 'popup') notify(t('search.popupBlocked'), 'error');
}
function focusSearch() { const q = $('#q'); if (!q || !cfg().search.show) return; q.focus({ preventScroll: true }); q.select(); }
