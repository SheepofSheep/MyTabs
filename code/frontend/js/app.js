'use strict';

/* ════════════ 17. 自定义交互：触发器 → 动作（接入 StartpageCore 注册表） ════════════ */
const anyOverlayOpen = () => { try { return !!$('dialog[open], .menu:popover-open'); } catch (e) { return !!$('dialog[open]'); } };
const hasTextSelection = () => { try { const s = window.getSelection && window.getSelection(); return !!(s && s.toString().trim()); } catch (e) { return false; } };
const isBlank = e => e.target instanceof Element && !e.target.closest('a,button,input,select,textarea,label,summary,[contenteditable],[popover],dialog,.widget,.edge,.editbar,.quickstart');
const gestureOk = e => isBlank(e) && !editMode && !anyOverlayOpen() && !hasTextSelection();

function nextWallpaper() {
  const i = WALLPAPERS.findIndex(p => p.id === cfg().wallpaper.preset), next = WALLPAPERS[(i + 1) % WALLPAPERS.length];
  commit(c => { c.wallpaper.kind = 'preset'; c.wallpaper.preset = next.id; });
  announce('壁纸：' + next.name);
}
function registerBuiltinActions() {
  const builtins = [
    {
      id: 'shortcuts.toggle',
      run: () => {
        if ($('#board') && $('#board').open) $('#board').close();
        else if (cfg().shortcuts.mode === 'always') commit(c => { c.shortcuts.mode = 'hidden'; c.layout.preset = 'custom'; });
        else if (typeof openBoard === 'function') openBoard();
      },
    },
    { id: 'shortcuts.open', run: () => { if (typeof openBoard === 'function') openBoard(); } },
    { id: 'settings.open', run: () => openSettings() },
    { id: 'search.focus', run: () => { if (typeof focusSearch === 'function') focusSearch(); } },
    { id: 'wallpaper.next', run: () => nextWallpaper() },
    { id: 'theme.toggle', run: () => commit(c => { c.appearance.theme = resolvedTheme() === 'dark' ? 'light' : 'dark'; }) },
    { id: 'layout.edit', run: () => { if (typeof setEditMode === 'function') setEditMode(true); } },
  ];
  for (const act of builtins) {
    if (!StartpageCore.hasAction(act.id)) {
      StartpageCore.registerAction({ id: act.id, validate: p => p, run: act.run });
    }
  }
}
function runAction(id, source) {
  if (!id || !StartpageCore.hasAction(id)) return false;
  const controller = new AbortController();
  try {
    StartpageCore.runAction(id, undefined, { signal: controller.signal, source: source || 'ui' });
    return true;
  } catch (e) {
    return false;
  }
}
function bindGestures() {
  let clickTimer = 0;
  document.addEventListener('click', e => {
    const preset = e.target.closest && e.target.closest('[data-preset]');
    if (preset) {
      if (typeof applyPreset === 'function') applyPreset(preset.dataset.preset);
      else {
        const p = LAYOUT_PRESETS[preset.dataset.preset];
        if (p) commit(c => { c.layout.preset = preset.dataset.preset; c.clock.show = p.clock; c.clock.showDate = p.date; c.shortcuts.mode = p.shortcuts; });
      }
      return;
    }
    if (!gestureOk(e) || e.button !== 0) return;
    const it = cfg().interactions;
    if (it.blankDblClick && it.blankClick) { clearTimeout(clickTimer); clickTimer = setTimeout(() => runAction(it.blankClick, 'mouse'), 240); }
    else if (it.blankClick) runAction(it.blankClick, 'mouse');
  });
  document.addEventListener('dblclick', e => {
    if (!gestureOk(e)) return;
    const id = cfg().interactions.blankDblClick; if (!id) return;
    clearTimeout(clickTimer); runAction(id, 'mouse');
  });
  document.addEventListener('contextmenu', e => {
    if (!gestureOk(e)) return;
    const id = cfg().interactions.blankRightClick;
    if (!id || !runAction(id, 'mouse')) return;
    e.preventDefault();
  });
  document.addEventListener('mousedown', e => { if (e.button === 1 && gestureOk(e) && StartpageCore.hasAction(cfg().interactions.blankMiddleClick)) e.preventDefault(); });
  document.addEventListener('auxclick', e => {
    if (e.button !== 1 || !gestureOk(e)) return;
    const id = cfg().interactions.blankMiddleClick;
    if (!id || !runAction(id, 'mouse')) return;
    e.preventDefault();
  });
  const KEYS = { '/': 'keyFocus', s: 'keyShortcuts', ',': 'keySettings', t: 'keyTheme', w: 'keyWallpaper' };
  document.addEventListener('keydown', e => {
    if (typeof editMode !== 'undefined' && editMode && e.key === 'Escape') { e.preventDefault(); setEditMode(false); return; }
    if (e.key === 'Escape' && !anyOverlayOpen() && $('#quickstart') && !$('#quickstart').hidden && !sug.open) {
      e.preventDefault(); dismissQuickStart(); return;
    }
    if (e.defaultPrevented || e.metaKey || e.altKey || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    if (anyOverlayOpen()) return;
    /* 带 Ctrl 的组合键在输入框聚焦时也生效；设置入口隐藏时始终保留 Ctrl+, 作为安全逃生键 */
    if (e.ctrlKey) {
      let id = e.key === ',' ? cfg().interactions.keySettingsMod : null;
      if (!id && e.key === ',' && cfg().appearance.settingsEntry === 'hidden') id = 'settings.open';
      if (id && runAction(id, 'keyboard')) e.preventDefault();
      return;
    }
    if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) return;
    const trigger = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!trigger) return;
    const id = cfg().interactions[trigger];
    if (id && runAction(id, 'keyboard')) e.preventDefault();
  });
}

/* ════════════ 18. 国际化静态 DOM 同步、渲染入口与启动 ════════════ */
let lastI18nLocale = null;
function applyI18n(force) {
  const loc = currentLocale();
  if (!force && lastI18nLocale === loc) return;
  lastI18nLocale = loc;
  const optionsMode = document.documentElement.dataset.page === 'options';
  document.title = optionsMode ? t('app.optionsTitle') : t('app.title');
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  const setAttr = (sel, attr, val) => { const el = $(sel); if (el) el.setAttribute(attr, val); };

  setText('#settings-title', t('settings.title'));
  setText('#settings-sub', Platform.isExtension ? t('app.subtitleExt') : t('app.subtitle'));
  setText('#options-back', t('app.backHome'));
  setAttr('#settings-close', 'aria-label', t('settings.close'));

  if (optionsMode) return;

  setAttr('#q', 'aria-label', t('search.ariaInput'));
  setAttr('#clear-btn', 'aria-label', t('search.clear'));
  setAttr('#clear-btn', 'title', t('search.clearTitle'));
  setAttr('#search-settings-btn', 'aria-label', t('search.settings'));
  setAttr('#search-settings-btn', 'title', t('search.settingsTitle'));
  setAttr('#w-clock', 'data-label', t('edit.widgetClock'));
  setAttr('#w-search', 'data-label', t('edit.widgetSearch'));
  setAttr('#w-shortcuts', 'data-label', t('edit.widgetShortcuts'));

  const hd = $('#hint-desktop');
  if (hd) hd.replaceChildren(t('hint.desktop'), ' ', h('kbd', null, 'gh'), ' ', t('hint.desktopMid'), ' ', h('kbd', null, 'Ctrl'), ' ', h('kbd', null, ','), ' ', t('hint.desktopEnd'));
  setText('#hint-short', t('hint.short'));
  setText('#hint-touch', t('hint.touch'));
  setAttr('#hint-close', 'aria-label', t('hint.close'));
  for (const ch of $$('.hint__presets .chip')) ch.textContent = t('preset.' + ch.dataset.preset);

  const es = $('#edge-shortcuts');
  if (es) es.replaceChildren(icon('grid', 16), t('edge.shortcuts'));
  const eg = $('#edge-settings');
  if (eg) {
    eg.setAttribute('aria-label', t('search.settings'));
    eg.replaceChildren(icon('sliders', 16), h('span', { class: 'edge__btn-label' }, t('edge.settings')), h('kbd', { 'aria-hidden': 'true' }, 'Ctrl'), h('kbd', { 'aria-hidden': 'true' }, ','));
  }

  setText('#editbar-title', t('edit.title'));
  setText('#editbar-hint', t('edit.hint'));
  setText('#snap-label', t('edit.snap'));
  setText('#layer-up', t('edit.layerUp'));
  setText('#layer-down', t('edit.layerDown'));
  setText('#layout-reset', t('edit.reset'));
  setText('#edit-done', t('edit.done'));

  setAttr('#board-back', 'aria-label', t('board.back'));
  setText('#board-title', t('board.title'));
  const ba = $('#board-add');
  if (ba) ba.replaceChildren(icon('plus', 16), t('board.add'));
  const bf = $('#board-folder');
  if (bf) { bf.setAttribute('aria-label', t('board.newFolder')); bf.replaceChildren(icon('folder', 16), h('span', { class: 'btn-label' }, t('board.newFolder'))); }
  setAttr('#board-settings', 'aria-label', t('board.settings'));
  setAttr('#board-close', 'aria-label', t('board.close'));
  setText('#board-undo', t('board.undo'));

  setText('#qs-title', t('qs.title'));
  setAttr('#qs-close', 'aria-label', t('qs.closeAria'));
  const ql1 = $('#qs-line1');
  if (ql1) ql1.replaceChildren(t('qs.line1a'), ' ', h('kbd', null, 'Ctrl'), ' ', h('kbd', null, ','), ' ', t('qs.line1b'));
  const ql2 = $('#qs-line2');
  if (ql2) ql2.replaceChildren(t('qs.line2a'), ' ', h('kbd', null, 'gh react'), ' ', t('qs.line2b'));
  setText('#qs-line3', t('qs.line3'));
  setText('#qs-add', t('qs.addFirst'));
  setText('#qs-import', t('qs.importJson'));
  setText('#qs-dismiss', t('qs.start'));
}

function dismissQuickStart() {
  if (!cfg().welcomeDismissed) commit(c => { c.welcomeDismissed = true; });
  else if ($('#quickstart')) $('#quickstart').hidden = true;
}
function renderQuickStart() {
  const qs = $('#quickstart');
  if (!qs) return;
  const c = cfg();
  const show = !c.welcomeDismissed && c.shortcuts.items.length === 0 && c.shortcuts.mode !== 'always' && !editMode;
  qs.hidden = !show;
}
function renderHint() {
  const el = $('#hint');
  if (!el) return;
  const qsVisible = $('#quickstart') && !$('#quickstart').hidden;
  el.hidden = !!cfg().hintDismissed || qsVisible;
}
function render() {
  applyTheme();
  applyI18n();
  if (document.documentElement.dataset.page === 'options') return;
  applyWallpaper(); renderSearchChrome(); renderClock(); renderQuickStart(); renderHint();
  applyLayout(); renderShortcuts(); applyLayout();
}

function bindDialogsCommon() {
  for (const d of $$('dialog')) d.addEventListener('cancel', e => { e.preventDefault(); closeTopLayer(d); });
  if ($('#editor-cancel')) $('#editor-cancel').addEventListener('click', () => closeTopLayer($('#editor')));
  if ($('#help-close')) {
    $('#help-close').replaceChildren(icon('x', 18));
    $('#help-close').addEventListener('click', () => closeTopLayer($('#help-dialog')));
  }
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    for (const d of $$('dialog[closedby="any"]')) {
      let pressed = false;
      const outside = e => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
      d.addEventListener('pointerdown', e => { pressed = outside(e, d); });
      d.addEventListener('pointerup', e => { if (pressed && outside(e, d)) closeTopLayer(d); pressed = false; });
    }
  }
}

function initOptions() {
  bindDialogsCommon();
  document.addEventListener('click', e => {
    const preset = e.target.closest && e.target.closest('[data-preset]');
    if (!preset) return;
    const p = LAYOUT_PRESETS[preset.dataset.preset];
    if (p) commit(c => { c.layout.preset = preset.dataset.preset; c.clock.show = p.clock; c.clock.showDate = p.date; c.shortcuts.mode = p.shortcuts; });
  });
  buildSettings();
  darkMQ.addEventListener('change', () => applyTheme());
  render();
  document.documentElement.dataset.ready = 'true';
  hydrateStorage();
  if (cfg().wallpaper.kind === 'local') loadLocalWall();
}

function init() {
  registerBuiltinActions();
  if (document.documentElement.dataset.page === 'options') {
    initOptions();
    return;
  }

  $('#engine-chev').append(icon('chevron-down', 14));
  $('#clear-btn').append(icon('x', 16));
  $('#search-settings-btn').append(icon('sliders', 17));
  $('#hint-close').append(icon('x', 16));
  $('#board-back').append(icon('arrow-left', 18));
  $('#board-settings').append(icon('sliders', 18));
  $('#board-close').append(icon('x', 18));
  $('#board-notice-close').append(icon('x', 16));
  $('#settings-close').append(icon('x', 18));
  if ($('#qs-close')) $('#qs-close').append(icon('x', 16));
  if (matchMedia('(hover: none)').matches) $('#edge-shortcuts').hidden = false;

  /* 搜索 */
  const q = $('#q');
  $('#search-form').addEventListener('submit', e => { e.preventDefault(); if (sug.active >= 0 && sug.items[sug.active]) activate(sug.items[sug.active]); else executeRoute(lastRoute); });
  q.addEventListener('input', () => { sug.open = true; sug.active = -1; updateRoute(); });
  q.addEventListener('focus', () => { if (q.value) { sug.open = true; updateRoute(); } });
  q.addEventListener('blur', hideSuggest);
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!sug.open) { sug.open = true; updateRoute(); }
      const n = sug.items.length; if (!n) return;
      e.preventDefault();
      sug.active = e.key === 'ArrowDown' ? (sug.active + 1) % n : (sug.active <= 0 ? n - 1 : sug.active - 1);
      setActive(sug.active);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.isComposing || e.keyCode === 229) return;
      if (sug.active >= 0 && sug.items[sug.active]) activate(sug.items[sug.active]);
      else $('#search-form').requestSubmit();
    } else if (e.key === 'Escape') {
      if (sug.open) { e.stopPropagation(); hideSuggest(); }
    } else if (e.key === 'Tab') hideSuggest();
  });
  $('#clear-btn').addEventListener('click', () => { q.value = ''; sug.active = -1; updateRoute(); q.focus({ preventScroll: true }); });
  $('#suggest').addEventListener('mousedown', e => e.preventDefault());
  $('#suggest').addEventListener('click', e => { const el = e.target.closest('.opt'); if (!el) return; const rowItem = sug.items[Number(el.dataset.i)]; if (rowItem) activate(rowItem); });

  /* 引擎列表 */
  $('#engine-btn').addEventListener('click', e => { const pop = $('#engine-list'); if (pop.matches(':popover-open')) pop.hidePopover(); else openEngineList(e.detail === 0); });
  $('#engine-btn').addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const pop = $('#engine-list');
    if (!pop.matches(':popover-open')) openEngineList(true); else { const f = $('.menu__item', pop); if (f) f.focus(); }
  });
  $('#engine-list').addEventListener('toggle', e => { const open = e.newState === 'open'; $('#engine-btn').setAttribute('aria-expanded', String(open)); if (!open) $('#engine-btn').focus({ preventScroll: true }); });
  $('#engine-list').addEventListener('click', e => { const it = e.target.closest('[role="option"]'); if (it) pickEngine(it); });
  menuKeys($('#engine-list'), pickEngine);

  /* 磁贴菜单 */
  $('#tile-menu').addEventListener('toggle', e => {
    if (e.newState === 'open') return;
    const tBtn = menuTrigger; menuTrigger = null;
    if (!tBtn) return;
    tBtn.setAttribute('aria-expanded', 'false'); tBtn.style.removeProperty('anchor-name');
    if (tBtn.isConnected) tBtn.focus({ preventScroll: true });
  });
  $('#tile-menu').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || !menuItemId) return; const id = menuItemId; $('#tile-menu').hidePopover(); tileAction(b.dataset.act, id); });
  menuKeys($('#tile-menu'), null);

  /* 网格与浮层 */
  bindGrid($('#home-grid')); bindGrid($('#board-grid'));
  $('#board').addEventListener('close', () => {
    boardFolderId = null; hideNotice();
    const tm = $('#tile-menu');
    if (tm.matches(':popover-open')) tm.hidePopover();
    if (tm.parentElement !== document.body) document.body.append(tm);
    const o = boardOpener;
    if (o && o.isConnected && o !== document.body && !o.closest('[hidden]')) o.focus({ preventScroll: true }); else focusSearch();
  });
  $('#board-back').addEventListener('click', () => { boardFolderId = null; renderBoard(true); const first = $('#board-grid .tile__main'); if (first) first.focus({ preventScroll: true }); });
  $('#board-close').addEventListener('click', () => closeTopLayer($('#board')));
  $('#board-settings').addEventListener('click', () => { $('#board').close(); openSettings('shortcuts'); });
  $('#board-add').addEventListener('click', () => openShortcutEditor(null, boardFolderId));
  $('#board-folder').addEventListener('click', () => openFolderEditor(null));
  $('#board-notice-close').addEventListener('click', hideNotice);
  $('#board-undo').addEventListener('click', () => undoLast());

  /* 快速开始引导 */
  if ($('#qs-close')) $('#qs-close').addEventListener('click', () => { dismissQuickStart(); focusSearch(); });
  if ($('#qs-dismiss')) $('#qs-dismiss').addEventListener('click', () => { dismissQuickStart(); focusSearch(); });
  if ($('#qs-add')) $('#qs-add').addEventListener('click', () => { dismissQuickStart(); openShortcutEditor(null, null); });
  if ($('#qs-import')) $('#qs-import').addEventListener('click', () => {
    dismissQuickStart();
    openSettings('data');
    const det = $('#pane [data-sec="data"] details');
    if (det) det.open = true;
  });

  /* 常驻入口 */
  $('#hint-close').addEventListener('click', () => { commit(c => { c.hintDismissed = true; }); focusSearch(); });
  $('#edge-shortcuts').addEventListener('click', () => openBoard());
  $('#edge-settings').addEventListener('click', () => openSettings());
  $('#search-settings-btn').addEventListener('click', () => openSettings());

  /* 设置 */
  $('#settings-close').addEventListener('click', () => closeTopLayer($('#settings')));
  $('#settings').addEventListener('close', () => { delete document.documentElement.dataset.drawer; $('#settings-status').textContent = ''; });
  buildSettings();

  /* 布局编辑 */
  $('#snap-switch').addEventListener('click', e => { editSnap = !editSnap; e.currentTarget.setAttribute('aria-checked', String(editSnap)); });
  $('#layer-up').addEventListener('click', () => shiftLayer(1));
  $('#layer-down').addEventListener('click', () => shiftLayer(-1));
  $('#layout-reset').addEventListener('click', () => { commit(c => { c.layout = defaultConfig().layout; }); announce('已重置布局'); });
  $('#edit-done').addEventListener('click', () => setEditMode(false));

  bindDialogsCommon();
  bindGestures();

  new ResizeObserver(() => { applyLayout(); if (cfg().shortcuts.mode === 'always' && !document.body.classList.contains('is-dragging')) renderShortcuts(); }).observe($('#stage'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderClock(); });
  darkMQ.addEventListener('change', () => { applyTheme(); applyWallInk(); });

  render();
  document.documentElement.dataset.ready = 'true';
  hydrateStorage();
  if (cfg().wallpaper.kind === 'local') loadLocalWall();
  if (location.hash === '#settings') openSettings();
  else if (location.hash === '#shortcuts') openBoard();
  else if (location.hash === '#edit') setEditMode(true);
  else if (cfg().search.show) focusSearch();
}
init();
