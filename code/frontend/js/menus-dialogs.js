'use strict';

/* ════════════ 11. 菜单：引擎列表与磁贴操作 ════════════ */
function positionPopover(pop, trigger) {
  if (window.CSS && CSS.supports && CSS.supports('position-area', 'block-end')) return;
  pop.style.inset = 'auto'; pop.style.margin = '0';
  const r = trigger.getBoundingClientRect(), pr = pop.getBoundingClientRect();
  let left = r.left, top = r.bottom + 6;
  if (left + pr.width > innerWidth - 8) left = innerWidth - 8 - pr.width;
  if (left < 8) left = 8;
  if (top + pr.height > innerHeight - 8) top = Math.max(8, r.top - 6 - pr.height);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
function menuKeys(box, onEnter) {
  box.addEventListener('keydown', e => {
    const items = $$('.menu__item', box).filter(i => !i.disabled), cur = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : cur < 0 ? 0 : (cur + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[n].focus(); items[n].scrollIntoView({ block: 'nearest' });
    } else if ((e.key === 'Enter' || e.key === ' ') && onEnter && cur >= 0 && items[cur].tagName !== 'BUTTON') {
      e.preventDefault(); onEnter(items[cur]);
    } else if (e.key === 'Tab') box.hidePopover();
  });
}
function openEngineList(viaKeyboard) {
  const pop = $('#engine-list'), btn = $('#engine-btn'), cur = currentEngine(), def = cfg().defaultEngineId;
  pop.replaceChildren(...cfg().engines.filter(e => e.enabled).map(e => h('div', { class: 'menu__item menu__item--engine', role: 'option', tabindex: '-1', 'aria-selected': String(e.id === cur.id), 'data-id': e.id },
    h('span', { class: 'menu__check' }, e.id === cur.id ? icon('check', 14) : null),
    engineMark(e, 17),
    h('span', { class: 'menu__label' }, e.name),
    h('span', { class: 'menu__meta' },
      e.prefix && h('kbd', { class: 'keycap' }, e.prefix),
      e.id === def && h('span', { class: 'tag tag--default' }, t('settings.tagDefault'))))));
  pop.showPopover();
  positionPopover(pop, btn);
  if (viaKeyboard) { const sel = $('[aria-selected="true"]', pop) || $('.menu__item', pop); if (sel) sel.focus(); }
}
function pickEngine(item) {
  manualEngineId = item.dataset.id;
  $('#engine-list').hidePopover();
  renderSearchChrome();
  announce(t('search.switchedEngine', { name: currentEngine().name }));
}
let menuTrigger = null, menuItemId = null;
function openTileMenu(btn, viaKeyboard) {
  const found = findItem(btn.dataset.more); if (!found) return;
  const isFolder = found.item.type === 'folder';
  if (menuTrigger && menuTrigger !== btn) menuTrigger.style.removeProperty('anchor-name');
  menuTrigger = btn; menuItemId = found.item.id;
  btn.style.setProperty('anchor-name', '--tile-anchor');
  btn.setAttribute('aria-expanded', 'true');
  const menu = $('#tile-menu');
  menu.style.setProperty('--anchor', '--tile-anchor');
  const host = $('#board') && $('#board').open ? $('#board') : document.body;
  if (menu.matches(':popover-open')) menu.hidePopover();
  if (menu.parentElement !== host) host.append(menu);
  const items = [
    { act: 'open', label: isFolder ? t('tile.openFolder') : t('tile.open') },
    ...(isFolder ? [] : [{ act: 'open-new', label: t('tile.openNew') }]),
    { hr: true },
    { act: 'edit', label: isFolder ? t('tile.rename') : t('tile.edit') },
    ...(isFolder ? [] : [
      { act: 'refresh-icon', label: t('tile.refreshIcon') },
      { act: 'duplicate', label: t('tile.duplicate') },
    ]),
    { act: 'back', label: t('tile.back') }, { act: 'forward', label: t('tile.forward') },
    { hr: true },
    { act: 'delete', label: t('tile.delete'), danger: true },
  ];
  menu.replaceChildren(...items.map(it => it.hr ? h('hr') : h('button', { type: 'button', class: 'menu__item' + (it.danger ? ' menu__item--danger' : ''), role: 'menuitem', 'data-act': it.act }, it.label)));
  menu.showPopover();
  positionPopover(menu, btn);
  if (viaKeyboard) { const first = $('.menu__item', menu); if (first) first.focus(); }
}

/* ════════════ 12. 编辑器与确认框 ════════════ */
let fieldSeq = 0;
function field(label, control, hint) {
  const id = 'f-' + (++fieldSeq), native = control.matches('input,select,textarea');
  const lab = native ? h('label', { class: 'field__label', for: id }, label) : h('span', { class: 'field__label', id }, label);
  if (native) control.id = id; else control.setAttribute('aria-labelledby', id);
  return h('div', { class: 'field' }, lab, control, hint && h('div', { class: 'field__hint' }, hint));
}
function openEditor(o) {
  const d = $('#editor'), body = $('#editor-body');
  $('#editor-title').textContent = o.title;
  body.replaceChildren(...o.fields);
  for (const el of $$('[aria-invalid]', body)) el.removeAttribute('aria-invalid');
  $('#editor-error').textContent = '';
  const del = $('#editor-delete');
  del.hidden = !o.onDelete;
  del.textContent = t('editor.delete');
  $('#editor-cancel').textContent = t('editor.cancel');
  const saveBtn = $('#editor-save');
  if (saveBtn) saveBtn.textContent = t('editor.save');
  del.onclick = o.onDelete ? () => { closeTopLayer(d).then(() => { o.onDelete(); if (o.afterClose) o.afterClose(); }); } : null;
  $('#editor-form').onsubmit = e => {
    e.preventDefault();
    const err = o.save();
    if (err) {
      setStatus($('#editor-error'), err, 'error');
      const bad = $('[aria-invalid="true"]', body); if (bad) bad.focus();
      return;
    }
    closeTopLayer(d).then(() => { if (o.afterClose) o.afterClose(); });
  };
  d.showModal();
  const first = $('input,select,button', body); if (first) first.focus();
}
function focusInGrid(id) {
  if (typeof activeGrid !== 'function') return;
  const grid = activeGrid(); if (!grid) return;
  const tileEl = id ? $('.tile[data-id="' + CSS.escape(id) + '"] .tile__main', grid) : null;
  const fb = $('.tile__main', grid) || (grid.id === 'board-grid' ? $('#board-add') : ($('#edge-settings') && !$('#edge-settings').hidden ? $('#edge-settings') : ($('#search-settings-btn') && !$('#search-settings-btn').hidden ? $('#search-settings-btn') : $('#q'))));
  if (fb) (tileEl || fb).focus({ preventScroll: true });
}
function segControl(options, value, onChange) {
  const el = h('div', { class: 'seg', role: 'radiogroup', style: { '--n': options.length } });
  el.append(h('span', { class: 'seg__thumb', 'aria-hidden': 'true' }));
  const btns = options.map(o => h('button', { type: 'button', role: 'radio', 'aria-checked': 'false', tabindex: '-1', 'data-value': String(o.value), onclick: () => { set(o.value); onChange(o.value); } }, o.label));
  el.append(...btns);
  let cur = value;
  function set(v) {
    cur = v;
    const i = Math.max(0, options.findIndex(o => String(o.value) === String(v)));
    el.style.setProperty('--i', i);
    btns.forEach((b, j) => { b.setAttribute('aria-checked', String(j === i)); b.tabIndex = j === i ? 0 : -1; });
  }
  el.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d == null && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = Math.max(0, options.findIndex(o => String(o.value) === String(cur)));
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (i + d + options.length) % options.length;
    btns[n].click(); btns[n].focus();
  });
  set(value);
  return { el, set, value: () => cur };
}
function openShortcutEditor(item, scopeId) {
  const isNew = !item, iconKind = item && item.icon ? item.icon.kind : 'auto';
  const name = h('input', { class: 'input', type: 'text', maxlength: '120', placeholder: t('editor.namePlaceholder'), value: item ? item.title : '' });
  const url = h('input', { class: 'input', type: 'text', inputmode: 'url', placeholder: 'https://example.com', value: item ? item.url : '', required: true });
  const iconUrl = h('input', { class: 'input', type: 'text', inputmode: 'url', placeholder: 'https://example.com/icon.png', value: item && item.icon && item.icon.kind === 'remote' ? item.icon.ref : '', 'aria-label': t('editor.iconUrl') });
  const iconUrlField = field(t('editor.iconUrl'), iconUrl);
  iconUrlField.hidden = iconKind !== 'remote';

  /* 本地自定义图标上传（IndexedDB asset 引用） */
  let uploadedAssetId = item && item.icon && item.icon.kind === 'asset' ? item.icon.ref : null;
  const assetPreview = h('div', { class: 'icon-preview' }, icon('image', 18));
  const assetStatus = h('span', { class: 'field__hint' }, uploadedAssetId ? t('editor.iconUploaded') : '');
  const assetFile = h('input', { type: 'file', class: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/x-icon,.ico', 'aria-label': t('editor.iconFile') });
  if (uploadedAssetId) {
    resolveAssetUrl(uploadedAssetId).then(src => {
      if (src) assetPreview.replaceChildren(h('img', { src, alt: '' }));
    });
  }
  const applyIconFile = async (f, fromPaste) => {
    const saved = await saveShortcutIconAsset(f);
    if (!saved.ok) { setStatus($('#editor-error'), saved.error || '无法保存本地图标', 'error'); return; }
    uploadedAssetId = saved.assetId;
    const src = await resolveAssetUrl(uploadedAssetId);
    if (src) assetPreview.replaceChildren(h('img', { src, alt: '' }));
    assetStatus.textContent = fromPaste ? t('editor.iconPasted') : t('editor.iconUploaded');
    if (kind.value() !== 'asset') {
      kind.set('asset');
      iconUrlField.hidden = true;
      assetField.hidden = false;
    }
    setStatus($('#editor-error'), '', '');
  };
  assetFile.addEventListener('change', async () => {
    const f = assetFile.files[0]; assetFile.value = ''; if (!f) return;
    await applyIconFile(f, false);
  });
  const assetRow = h('div', { class: 'icon-preview-row' }, assetPreview, h('div', { style: { display: 'grid', gap: '4px', minWidth: '0', flex: '1' } }, assetFile, assetStatus));
  const assetField = field(t('editor.iconFile'), assetRow, t('editor.iconFileHint'));
  assetField.hidden = iconKind !== 'asset';

  const kind = segControl([
    { value: 'auto', label: t('editor.iconAuto') },
    { value: 'letter', label: t('editor.iconLetter') },
    { value: 'asset', label: t('editor.iconAsset') },
    { value: 'remote', label: t('editor.iconRemote') },
  ], iconKind, v => {
    iconUrlField.hidden = v !== 'remote';
    assetField.hidden = v !== 'asset';
  });

  /* 支持在编辑器中直接 Ctrl+V 粘贴剪贴板图片设为本地图标 */
  const editorDialog = $('#editor');
  const onPasteImage = async e => {
    if (!editorDialog || !editorDialog.open) return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.kind === 'file' && /^image\//i.test(it.type)) {
        const f = it.getAsFile();
        if (f) { e.preventDefault(); await applyIconFile(f, true); return; }
      }
    }
  };
  editorDialog.addEventListener('paste', onPasteImage);
  editorDialog.addEventListener('close', () => editorDialog.removeEventListener('paste', onPasteImage), { once: true });
  const iconCtlWrap = h('div', { class: 'actions', style: { alignItems: 'center' } },
    kind.el,
    !isNew && h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => { if (typeof refreshShortcutIconUI === 'function') refreshShortcutIconUI(item); } }, icon('refresh', 14), t('editor.iconRefresh')));

  const mode = h('select', { class: 'select' }, h('option', { value: '' }, t('editor.openModeDefault', { mode: modeLabel(cfg().shortcuts.openMode) })), ...OPEN_MODES.map(m => h('option', { value: m }, modeLabel(m))));
  mode.value = item && item.openMode ? item.openMode : '';
  const folders = cfg().shortcuts.items.filter(x => x.type === 'folder');
  const scope = h('select', { class: 'select' }, h('option', { value: '' }, t('editor.root')), ...folders.map(f => h('option', { value: f.id }, f.title)));
  scope.value = scopeId || '';
  const fields = [field(t('editor.name'), name), field(t('editor.url'), url, t('editor.urlHint')), field(t('editor.icon'), iconCtlWrap), assetField, iconUrlField, field(t('editor.openMode'), mode)];
  if (!isNew && folders.length) fields.push(field(t('editor.folder'), scope));
  let newId = null;
  openEditor({
    title: isNew ? t('editor.addShortcut') : t('editor.editShortcut'),
    fields,
    afterClose: () => focusInGrid(isNew ? newId : item.id),
    save: () => {
      let u = url.value.trim();
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      const err = validateUrl(u);
      url.setAttribute('aria-invalid', err ? 'true' : 'false');
      if (err) return '网址无效：' + err;
      let ic = { kind: 'auto' };
      if (kind.value() === 'letter') ic = { kind: 'letter' };
      else if (kind.value() === 'asset') {
        if (!uploadedAssetId) return t('editor.iconMissing');
        ic = { kind: 'asset', ref: uploadedAssetId };
      }
      else if (kind.value() === 'remote') {
        const ref = iconUrl.value.trim(), ie = validateUrl(ref);
        iconUrl.setAttribute('aria-invalid', ie ? 'true' : 'false');
        if (ie) return '图标地址无效：' + ie;
        ic = { kind: 'remote', ref };
      }
      const title = name.value.trim().slice(0, LIMITS.title) || hostOf(u), openMode = mode.value || undefined;
      const grid = typeof activeGrid === 'function' ? activeGrid() : null;
      const before = grid ? captureRects(grid) : null;
      commit(c => {
        if (isNew) {
          const s = { id: newId = uid(), type: 'shortcut', title, url: u, icon: ic };
          if (openMode) s.openMode = openMode;
          const f = scopeId ? findItem(scopeId, c.shortcuts.items) : null;
          (f ? f.item.items : c.shortcuts.items).push(s);
        } else {
          const f = findItem(item.id, c.shortcuts.items); if (!f) return;
          Object.assign(f.item, { title, url: u, icon: ic });
          if (openMode) f.item.openMode = openMode; else delete f.item.openMode;
          const want = scope.value;
          if (want !== (scopeId || '')) { f.list.splice(f.index, 1); (want ? findItem(want, c.shortcuts.items).item.items : c.shortcuts.items).push(f.item); }
        }
      });
      pruneUnusedAssets(cfg());
      if (before) playFlip(grid, before, newId ? [newId] : null);
      announce(isNew ? '已添加“' + title + '”' : '已保存“' + title + '”');
      return null;
    },
    onDelete: isNew ? null : () => deleteItem(findItem(item.id)),
  });
}
function openFolderEditor(folder) {
  const isNew = !folder;
  const name = h('input', { class: 'input', type: 'text', maxlength: '120', placeholder: t('editor.folderPlaceholder'), value: folder ? folder.title : '', required: true });
  let newId = null;
  openEditor({
    title: isNew ? t('editor.addFolder') : t('editor.renameFolder'),
    fields: [field(t('editor.name'), name)],
    afterClose: () => focusInGrid(isNew ? newId : folder.id),
    save: () => {
      const title = name.value.trim().slice(0, LIMITS.title);
      name.setAttribute('aria-invalid', title ? 'false' : 'true');
      if (!title) return t('editor.folderEmptyErr');
      const grid = typeof activeGrid === 'function' ? activeGrid() : null;
      const before = grid ? captureRects(grid) : null;
      commit(c => {
        if (isNew) c.shortcuts.items.push({ id: newId = uid(), type: 'folder', title, items: [] });
        else { const f = findItem(folder.id, c.shortcuts.items); if (f) f.item.title = title; }
      });
      if (before) playFlip(grid, before, newId ? [newId] : null);
      announce(isNew ? '已新建文件夹“' + title + '”' : '已重命名为“' + title + '”');
      return null;
    },
    onDelete: isNew ? null : () => deleteItem(findItem(folder.id)),
  });
}
function openEngineEditor(engine) {
  const isNew = !engine;
  const name = h('input', { class: 'input', type: 'text', maxlength: '40', value: engine ? engine.name : '', required: true });
  const prefix = h('input', { class: 'input', type: 'text', maxlength: '16', placeholder: t('editor.prefixPlaceholder'), value: engine && engine.prefix ? engine.prefix : '' });
  const tpl = h('input', { class: 'input', type: 'text', inputmode: 'url', placeholder: 'https://example.com/search?q={query}', value: engine ? engine.searchUrl : '', required: true });
  const mode = h('select', { class: 'select' }, ...OPEN_MODES.map(m => h('option', { value: m }, modeLabel(m))));
  mode.value = engine ? engine.openMode : 'new';
  const enabled = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(engine ? engine.enabled : true), onclick: () => enabled.setAttribute('aria-checked', String(enabled.getAttribute('aria-checked') !== 'true')) });
  let savedId = engine ? engine.id : null, removed = false;
  openEditor({
    title: isNew ? t('editor.addEngine') : t('editor.editEngine'),
    fields: [field(t('editor.name'), name), field(t('editor.prefix'), prefix, t('editor.prefixHint')), field(t('editor.tpl'), tpl, t('editor.tplHint')), field(t('editor.openMode'), mode), field(t('editor.enabled'), enabled)],
    afterClose: () => {
      const rows = $$('#engine-rows .engine-row'), list = cfg().engines;
      const i = removed ? Math.min(list.findIndex(e => e.id === savedId), list.length - 1) : list.findIndex(e => e.id === savedId);
      const b = rows[Math.max(0, i)] && $('button', rows[Math.max(0, i)]);
      if (b) b.focus({ preventScroll: true });
    },
    save: () => {
      const n = name.value.trim().slice(0, 40);
      name.setAttribute('aria-invalid', n ? 'false' : 'true');
      if (!n) return '名称不能为空';
      const tplVal = tpl.value.trim(), te = templateError(tplVal);
      tpl.setAttribute('aria-invalid', te ? 'true' : 'false');
      if (te) return '搜索地址模板无效：' + te;
      let p = prefix.value.trim(); if (!p) p = null;
      prefix.setAttribute('aria-invalid', p && /\s/.test(p) ? 'true' : 'false');
      if (p && /\s/.test(p)) return '前缀不能包含空格';
      const clash = p && cfg().engines.find(e => e.id !== (engine && engine.id) && e.prefix && e.prefix.toLowerCase() === p.toLowerCase());
      if (clash) { prefix.setAttribute('aria-invalid', 'true'); return '前缀“' + p + '”已被“' + clash.name + '”使用'; }
      const en = enabled.getAttribute('aria-checked') === 'true';
      commit(c => {
        if (isNew) c.engines.push({ id: savedId = uid(), name: n, glyph: '', prefix: p, searchUrl: tplVal, enabled: en, openMode: mode.value });
        else { const e = c.engines.find(x => x.id === engine.id); if (e) Object.assign(e, { name: n, prefix: p, searchUrl: tplVal, enabled: en, openMode: mode.value }); }
      });
      renderEngineList();
      announce(isNew ? '已添加搜索引擎“' + n + '”' : '已保存搜索引擎“' + n + '”');
      return null;
    },
    onDelete: isNew ? null : () => {
      if (cfg().engines.length <= 1) { notify('至少需要保留一个搜索引擎。', 'error'); return; }
      removed = true;
      commit(c => { c.engines = c.engines.filter(x => x.id !== engine.id); });
      renderEngineList();
      announce('已删除搜索引擎“' + engine.name + '”');
    },
  });
}
function confirmDialog(o) {
  return new Promise(resolve => {
    const d = $('#confirm');
    $('#confirm-title').textContent = o.title;
    $('#confirm-text').textContent = o.text || '';
    $('#confirm-actions').replaceChildren(...o.actions.map(a => h('button', { type: 'submit', class: 'btn' + (a.kind ? ' btn--' + a.kind : ''), value: a.value, autofocus: !!a.autofocus }, a.label)));
    const onClose = () => { d.removeEventListener('close', onClose); const v = d.returnValue; d.returnValue = ''; resolve(v); };
    d.addEventListener('close', onClose);
    d.showModal();
  });
}

/* ? 教程弹窗：按需展开步骤指南，遵循 light-dismiss 与 Esc 关闭 */
function helpBtn(topicId) {
  return h('button', {
    type: 'button',
    class: 'help-btn',
    'data-help': topicId,
    'aria-label': t('settings.helpAria'),
    title: t('settings.helpAria'),
    onclick: () => openHelp(topicId),
  }, '?');
}
function openHelp(topicId) {
  const data = typeof getHelpTopic === 'function' ? getHelpTopic(topicId) : null;
  const d = $('#help-dialog');
  if (!data || !d) return;
  $('#help-title').textContent = data.title;
  const body = $('#help-body');
  const nodes = [];
  if (data.intro) nodes.push(h('p', { class: 'help-dialog__intro' }, data.intro));
  if (Array.isArray(data.steps) && data.steps.length) {
    nodes.push(h('ol', { class: 'help-steps' }, ...data.steps.map((s, idx) =>
      h('li', { class: 'help-step' },
        h('span', { class: 'help-step__num', 'aria-hidden': 'true' }, String(idx + 1)),
        h('div', null,
          h('div', { class: 'help-step__title' }, s.title),
          h('div', { class: 'help-step__text' }, s.text))))));
  }
  if (data.code) nodes.push(h('pre', { class: 'help-code' }, h('code', null, data.code)));
  if (data.tip) nodes.push(h('p', { class: 'help-tip' }, data.tip));
  body.replaceChildren(...nodes);

  const foot = $('#help-foot');
  const actions = [];
  if (Array.isArray(data.actions)) {
    if (data.actions.includes('copy-prompt')) {
      actions.push(h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => copyText(AI_PROMPT, '已复制 AI 转换提示词。') }, t('settings.copyPrompt')));
    }
    if (data.actions.includes('copy-example')) {
      actions.push(h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => copyText(EXAMPLE_DOC, '已复制格式示例。') }, t('settings.copyExample')));
    }
  }
  const doneBtn = h('button', { type: 'button', class: 'btn btn--primary btn--sm', onclick: () => closeTopLayer(d) }, t('help.close'));
  actions.push(doneBtn);
  foot.replaceChildren(...actions);

  if (!d.open) d.showModal();
  doneBtn.focus({ preventScroll: true });
}

/* ════════════ 13. 通知 ════════════ */
const toasts = [];
function restack() { toasts.forEach((tItem, i) => tItem.el.style.setProperty('--stack', i)); }
function toast(message, o) {
  o = o || {};
  const life = o.life || 5000;
  const el = h('div', { class: 'toast', popover: 'manual' },
    icon('info', 18), h('span', { class: 'toast__text' }, message),
    o.action && h('button', { type: 'button', class: 'toast__action', onclick: () => { tItem.dismiss(); o.onAction(); } }, o.action),
    h('button', { type: 'button', class: 'toast__close', 'aria-label': '关闭通知', onclick: () => tItem.dismiss() }, icon('x', 16)),
    h('span', { class: 'toast__bar', style: { '--life': life + 'ms' }, 'aria-hidden': 'true' }));
  $('#toasts').append(el);
  const tItem = { el, timer: 0, dead: false, dismiss: null };
  tItem.dismiss = () => {
    if (tItem.dead) return; tItem.dead = true; clearTimeout(tItem.timer);
    closeTopLayer(el).then(() => { el.remove(); const i = toasts.indexOf(tItem); if (i >= 0) toasts.splice(i, 1); restack(); });
  };
  const arm = () => { clearTimeout(tItem.timer); tItem.timer = setTimeout(tItem.dismiss, life); };
  el.addEventListener('pointerenter', () => clearTimeout(tItem.timer));
  el.addEventListener('pointerleave', arm);
  el.addEventListener('focusin', () => clearTimeout(tItem.timer));
  el.addEventListener('focusout', arm);
  el.showPopover(); arm();
  toasts.push(tItem); restack();
  if (toasts.length > 3) toasts[0].dismiss();
  if (typeof el.ariaNotify === 'function') el.ariaNotify(message); else announce(message);
  return tItem.dismiss;
}
function notify(message, kind) {
  const modal = $('dialog[open]:modal');
  if (modal) { const s = $('[data-status]', modal); if (s) { setStatus(s, (kind === 'error' ? '错误：' : '') + message, kind); return; } }
  if (document.documentElement.dataset.page === 'options') {
    const s = $('#settings-status');
    if (s) { setStatus(s, (kind === 'error' ? '错误：' : '') + message, kind); return; }
  }
  toast(message);
}
function setStatus(el, text, kind, action) {
  if (!el) return;
  el.dataset.kind = kind || '';
  el.replaceChildren(text);
  if (action) el.append(h('button', { type: 'button', class: 'btn btn--sm', onclick: action.run }, action.label));
}
