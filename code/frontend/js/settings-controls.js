'use strict';

/* ════════════ 15. 设置：控件工厂与同步 ════════════ */
let rowSeq = 0;
function row(label, ctl, o) {
  o = o || {};
  const id = 'row-' + (++rowSeq);
  ctl.setAttribute('aria-labelledby', id);
  const r = h('div', { class: 'row' },
    h('div', { class: 'row__text' }, h('div', { class: 'row__label', id }, label), o.hint && h('div', { class: 'row__hint' }, o.hint)),
    h('div', { class: 'row__ctl' }, ctl));
  if (o.when) { r.dataset.when = o.when; if ('eq' in o) r.dataset.eq = String(o.eq); else if (o.in) r.dataset.in = o.in; }
  if (ctl.matches('.seg,.swatches,.input,.file,.color-picker-block') || ctl.querySelector('.seg,.swatches,.input,.file,.color-picker-block')) r.classList.add('row--stack');
  return r;
}
const group = (title, ...kids) => h('section', { class: 'group' },
  h('div', { class: 'group__head' }, h('h3', { class: 'group__title' }, title)),
  h('div', { class: 'panel' }, ...kids));
const groupWithHelp = (title, topicId, ...kids) => h('section', { class: 'group' },
  h('div', { class: 'group__head' }, h('h3', { class: 'group__title' }, title), helpBtn(topicId)),
  h('div', { class: 'panel' }, ...kids));

function toggle(path, after) {
  const b = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': 'false', 'data-bind': path, onclick: () => commit(c => { setPath(c, path, !getPath(c, path)); if (after) after(c); }) });
  return b;
}
function segmented(path, options, after) {
  const ctl = segControl(options, getPath(cfg(), path), v => commit(c => { setPath(c, path, v); if (after) after(c); }));
  ctl.el.dataset.bind = path; ctl.el._set = ctl.set;
  return ctl.el;
}
function slider(path, o, after) {
  const scale = o.scale || 1;
  const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step || 1, 'data-bind': path, 'data-scale': scale, 'data-unit': o.unit || '' });
  input.addEventListener('input', () => commit(c => { setPath(c, path, Number(input.value) / scale); if (after) after(c); }));
  return h('div', { class: 'range' }, input, h('output', { 'aria-hidden': 'true' }));
}
function select(path, options, after) {
  const el = h('select', { class: 'select', 'data-bind': path }, ...options.map(o => h('option', { value: String(o.value == null ? '' : o.value) }, o.label)));
  el.addEventListener('change', () => commit(c => { setPath(c, path, el.value === '' ? null : el.value); if (after) after(c); }));
  return el;
}
function text(path, o) {
  o = o || {};
  const el = h('input', { class: 'input', type: 'text', placeholder: o.placeholder || '', 'data-bind': path, spellcheck: 'false', maxlength: '80' });
  el.addEventListener('input', () => commit(c => setPath(c, path, el.value.slice(0, 80))));
  return el;
}
function color(path) {
  const el = h('input', { type: 'color', class: 'color', 'data-bind': path });
  el.addEventListener('input', () => commit(c => setPath(c, path, el.value)));
  return el;
}
function syncLabelTypographyUI(root) {
  const sc = cfg().shortcuts;
  const mode = sc.labelColorMode || 'auto';
  const hex = (sc.labelColor || '#111316').toLowerCase();
  const rgb = hexToRgb(hex);

  for (const b of $$('[data-label-preset]', root)) {
    const p = b.dataset.labelPreset;
    const active = (p === 'auto' && mode === 'auto') || (p === 'white' && mode === 'custom' && hex === '#ffffff') || (p === 'black' && mode === 'custom' && hex === '#111316');
    b.setAttribute('aria-pressed', String(active));
  }
  const colorInp = $('#sc-label-color', root);
  if (colorInp && colorInp.value.toLowerCase() !== hex) colorInp.value = hex;
  const rInp = $('#sc-label-r', root), gInp = $('#sc-label-g', root), bInp = $('#sc-label-b', root);
  if (rInp && document.activeElement !== rInp) rInp.value = String(rgb.r);
  if (gInp && document.activeElement !== gInp) gInp.value = String(rgb.g);
  if (bInp && document.activeElement !== bInp) bInp.value = String(rgb.b);
  const hexOut = $('#sc-label-hex', root);
  if (hexOut) hexOut.textContent = mode === 'auto' ? t('settings.colorAuto') : hex.toUpperCase();

  const preview = $('#label-preview', root);
  if (preview && typeof applyShortcutTypography === 'function') {
    applyShortcutTypography(preview);
  } else if (preview) {
    /* options.html 未加载 shortcuts.js 时独立计算预览样式 */
    const isCustom = mode === 'custom' && /^#[0-9a-f]{6}$/i.test(hex);
    const bold = !!sc.labelBold;
    const strokeMode = sc.labelStroke || 'none';
    const effHex = isCustom ? hex : (resolvedTheme() === 'dark' ? '#f3f5f7' : '#111316');
    let strokeW = '0px', strokeCol = 'transparent';
    if (strokeMode !== 'none') {
      strokeW = bold ? '3px' : '2.4px';
      if (strokeMode === 'dark') strokeCol = 'rgba(11,13,16,0.92)';
      else if (strokeMode === 'light') strokeCol = 'rgba(255,255,255,0.95)';
      else strokeCol = contrastStrokeForHex(effHex) === '#111316' ? 'rgba(11,13,16,0.92)' : 'rgba(255,255,255,0.95)';
    }
    preview.style.setProperty('--label-color', isCustom ? hex : 'var(--ink)');
    preview.style.setProperty('--label-weight', bold ? '700' : '500');
    preview.style.setProperty('--label-font', bold ? '"PingFang SC","Microsoft YaHei UI","Hiragino Sans GB","Noto Sans CJK SC",sans-serif' : 'var(--font-ui)');
    preview.style.setProperty('--label-stroke-w', strokeW);
    preview.style.setProperty('--label-stroke-color', strokeCol);
    preview.style.setProperty('--label-shadow', sc.labelShadow ? '0 1px 3px rgba(0,0,0,0.58), 0 0 8px rgba(0,0,0,0.28)' : 'none');
  }
}
function syncNavBadges(root) {
  const c = cfg();
  const scBadge = $('#nav-badge-shortcuts', root);
  if (scBadge) scBadge.textContent = String(c.shortcuts.items.length);
  const engBadge = $('#nav-badge-search', root);
  if (engBadge) engBadge.textContent = String(c.engines.filter(e => e.enabled).length);
  const intBadge = $('#nav-badge-interactions', root);
  if (intBadge) {
    const unk = detectInteractionConflicts(c.interactions).unknown.length;
    intBadge.hidden = !unk;
    intBadge.textContent = unk ? String(unk) : '';
  }
}
/* 配置变化后把控件状态同步回 DOM（不重建设置面板，避免丢失焦点与拖动状态） */
function syncControls(root) {
  const c = cfg();
  for (const el of $$('[data-bind]', root)) {
    const v = getPath(c, el.dataset.bind);
    if (el.classList.contains('switch')) el.setAttribute('aria-checked', String(el.dataset.on ? v === el.dataset.on : !!v));
    else if (el.classList.contains('seg')) el._set(v);
    else if (el.classList.contains('pos-grid')) {
      for (const b of $$('button', el)) b.setAttribute('aria-pressed', String(b.dataset.value === String(v || 'center')));
    }
    else if (el.classList.contains('swatches')) {
      const kind = el.dataset.kind ? getPath(c, el.dataset.kind) : 'preset';
      for (const b of $$('button', el)) b.setAttribute('aria-pressed', String(b.dataset.value === String(v) && kind === 'preset'));
    }
    else if (el.type === 'range') {
      const sc = Number(el.dataset.scale) || 1, n = Math.round(v * sc), unit = el.dataset.unit || '';
      if (Number(el.value) !== n) el.value = n;
      const out = $('output', el.parentElement); if (out) out.textContent = n + unit;
      el.setAttribute('aria-valuetext', n + unit);
      const lo = Number(el.min), hi = Number(el.max);
      el.style.setProperty('--fill', (hi > lo ? ((n - lo) / (hi - lo)) * 100 : 0) + '%');
    }
    else if (el.tagName === 'SELECT') { const s = String(v == null ? '' : v); if (el.value !== s) el.value = s; }
    else if (el.tagName === 'INPUT') { const s = String(v == null ? '' : v); if (el.value !== s) el.value = s; }
  }
  for (const el of $$('[data-when]', root)) {
    const v = getPath(c, el.dataset.when);
    const ok = 'eq' in el.dataset ? String(v) === el.dataset.eq : el.dataset.in ? el.dataset.in.split(',').includes(String(v)) : !!v;
    el.classList.toggle('is-off', !ok);
    for (const ctl of $$('button,input,select,textarea', el)) ctl.disabled = !ok;
  }
  for (const b of $$('[data-preset]', root)) b.setAttribute('aria-pressed', String(b.dataset.preset === c.layout.preset));
  syncLabelTypographyUI(root);
  syncNavBadges(root);

  const ds = $('#data-status', root);
  if (ds) {
    const items = c.shortcuts.items, folders = items.filter(x => x.type === 'folder').length;
    ds.replaceChildren(
      h('span', { class: 'stat-pill' }, h('strong', null, String(items.length)), ' 项快捷方式'),
      h('span', { class: 'stat-pill' }, h('strong', null, String(folders)), ' 个文件夹'),
      h('span', { class: 'stat-pill' }, h('strong', null, String(c.engines.length)), ' 个搜索引擎'),
      h('span', { class: 'stat-pill' }, Platform.isExtension ? '扩展模式 · 仅存本地' : '仅存本地'),
    );
  }
}
function renderEngineList() {
  const box = $('#engine-rows'), c = cfg();
  if (!box) return;
  const hostText = tpl => { try { return hostOf(tpl.replace('{query}', 'q')); } catch (e) { return ''; } };
  box.replaceChildren(...c.engines.map(e => {
    const isDef = e.id === c.defaultEngineId;
    return h('div', { class: 'engine-row' + (!e.enabled ? ' is-disabled' : '') },
      h('div', { class: 'engine-row__brand' }, engineMark(e, 18)),
      h('div', { class: 'engine-row__info' },
        h('div', { class: 'engine-row__title' },
          h('span', { class: 'engine-row__name' }, e.name),
          isDef && h('span', { class: 'tag tag--default' }, t('settings.tagDefault')),
          !e.enabled && h('span', { class: 'tag tag--muted' }, t('settings.tagDisabled'))),
        h('div', { class: 'engine-row__host' }, hostText(e.searchUrl))),
      h('div', { class: 'engine-row__prefix' }, e.prefix ? h('kbd', { class: 'keycap', title: t('editor.prefix') }, e.prefix) : h('span', { class: 'engine-row__dash', 'aria-hidden': 'true' }, '—')),
      h('div', { class: 'engine-row__ops' },
        !isDef && e.enabled && h('button', { type: 'button', class: 'btn btn--ghost btn--sm engine-row__def', onclick: () => { commit(cfg0 => { cfg0.defaultEngineId = e.id; }); renderEngineList(); announce('默认引擎已设为 ' + e.name); } }, t('settings.setDefault')),
        h('button', { type: 'button', class: 'btn btn--outline btn--sm', 'aria-label': t('tile.edit') + ' ' + e.name, onclick: () => openEngineEditor(e) }, t('tile.edit'))));
  }));
  const sel = $('#default-engine');
  if (sel) sel.replaceChildren(...c.engines.filter(e => e.enabled).map(e => h('option', { value: e.id }, e.name)));
}
