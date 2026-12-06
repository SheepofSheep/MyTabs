'use strict';

/* ════════════ 10. 快捷方式：磁贴、桌面级网格/自由放置、文字样式与浮层 ════════════ */
function findItem(id, list, folder) {
  list = list || cfg().shortcuts.items; folder = folder || null;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it.id === id) return { list, index: i, item: it, folder };
    if (it.type === 'folder') { const r = findItem(id, it.items, it); if (r) return r; }
  }
  return null;
}
function shouldLoadIcon(s) {
  const ic = s.icon || { kind: 'auto' };
  if (ic.kind === 'asset' && ic.ref) return true;
  if (ic.kind === 'remote' && ic.ref) return true;
  if (ic.kind === 'letter') return false;
  const sc = cfg().shortcuts;
  const source = sc.iconSource || 'auto';
  if (source === 'letter') return false;
  if (source === 'auto') return Platform.isExtension;
  return source === 'site' || source === 'thirdparty';
}
function applyShortcutTypography(targetEl) {
  if (!targetEl) return;
  const sc = cfg().shortcuts;
  const isCustomColor = sc.labelColorMode === 'custom' && /^#[0-9a-f]{6}$/i.test(sc.labelColor || '');
  const colorVal = isCustomColor ? sc.labelColor : 'var(--ink)';
  const effectiveHex = isCustomColor ? sc.labelColor : (resolvedTheme() === 'dark' ? '#f3f5f7' : '#111316');
  const bold = !!sc.labelBold;
  const strokeMode = sc.labelStroke || 'none';
  let strokeW = '0px', strokeColor = 'transparent';
  if (strokeMode !== 'none') {
    strokeW = bold ? '3px' : '2.4px';
    if (strokeMode === 'dark') strokeColor = 'rgba(11,13,16,0.92)';
    else if (strokeMode === 'light') strokeColor = 'rgba(255,255,255,0.95)';
    else strokeColor = contrastStrokeForHex(effectiveHex) === '#111316' ? 'rgba(11,13,16,0.92)' : 'rgba(255,255,255,0.95)';
  }
  const shadow = sc.labelShadow ? '0 1px 3px rgba(0,0,0,0.58), 0 0 8px rgba(0,0,0,0.28)' : 'none';
  targetEl.style.setProperty('--label-color', colorVal);
  targetEl.style.setProperty('--label-weight', bold ? '700' : '500');
  targetEl.style.setProperty('--label-font', bold ? '"PingFang SC","Microsoft YaHei UI","Hiragino Sans GB","Noto Sans CJK SC","Source Han Sans SC",sans-serif' : 'var(--font-ui)');
  targetEl.style.setProperty('--label-track', bold ? '0.015em' : '0');
  targetEl.style.setProperty('--label-stroke-w', strokeW);
  targetEl.style.setProperty('--label-stroke-color', strokeColor);
  targetEl.style.setProperty('--label-shadow', shadow);
}
function buildFallbackArt(s, host, style) {
  const wrap = h('span', { class: 'avatar__fallback' });
  const allowBrand = cfg().shortcuts.brandIcons !== false && (!s.icon || s.icon.kind === 'auto');
  const brand = allowBrand && typeof siteBrandSpec === 'function' ? siteBrandSpec(host) : null;
  if (brand) {
    wrap.classList.add('avatar__fallback--brand');
    wrap.style.setProperty('--brand-bg', brand.bg);
    wrap.style.setProperty('--brand-fg', brand.fg);
    const mark = document.createElement('span');
    mark.className = 'avatar__brand-svg';
    mark.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" focusable="false">' + brand.svg + '</svg>';
    wrap.append(mark);
    return wrap;
  }
  if (style === 'monogram') {
    wrap.append(
      h('span', { class: 'avatar__bar' }),
      h('span', { class: 'avatar__code' }, shortCodeOf(s.title, host))
    );
    return wrap;
  }
  const markName = semanticMark(host, s.title);
  if (style === 'glyph') {
    wrap.append(
      h('span', { class: 'avatar__mark' }, icon(markName, 22)),
      h('span', { class: 'avatar__dot' })
    );
    return wrap;
  }
  wrap.append(
    motifBackdrop(host),
    h('span', { class: 'avatar__mark' }, icon(markName, 22))
  );
  return wrap;
}
function avatar(s, cls) {
  const host = hostOf(s.url);
  const h1 = hueOf(host);
  const h2 = (h1 + 32) % 360;
  const fallbackStyle = cfg().shortcuts.fallbackStyle || 'emblem';
  const a = h('span', {
    class: 'avatar' + (cls ? ' ' + cls : ''),
    style: { '--h': h1, '--h2': h2 },
    dataset: { fallback: fallbackStyle, iconState: 'fallback', shortcutId: s.id },
    'aria-hidden': 'true',
  }, buildFallbackArt(s, host, fallbackStyle));
  if (shouldLoadIcon(s)) {
    const isCustom = s.icon && (s.icon.kind === 'remote' || s.icon.kind === 'asset');
    const img = h('img', {
      class: 'avatar__img' + (isCustom ? ' avatar__img--remote' : ''),
      alt: '',
      draggable: 'false',
      decoding: 'async',
      hidden: true,
    });
    a.append(img);
    FaviconQueue.enqueue(s, img, a);
  }
  return a;
}
function refreshShortcutIconUI(s) {
  if (!s || s.type !== 'shortcut') return;
  const sc = cfg().shortcuts;
  const source = sc.iconSource || 'auto';
  const overrideSource = (!Platform.isExtension && (source === 'auto' || source === 'letter') && (!s.icon || s.icon.kind === 'auto')) ? 'site' : undefined;
  const avatars = $$('.avatar[data-shortcut-id="' + CSS.escape(s.id) + '"]');
  if (avatars.length) {
    for (const a of avatars) {
      let img = $('.avatar__img', a);
      if (!img) {
        img = h('img', { class: 'avatar__img', alt: '', draggable: 'false', decoding: 'async', hidden: true });
        a.append(img);
      }
      FaviconQueue.enqueue(s, img, a, { force: true, iconSource: overrideSource, fetchOrigin: Platform.isExtension && !!sc.originFetch });
    }
  } else {
    FaviconQueue.refresh(s);
  }
  notify(t('tile.refreshStarted', { title: s.title }));
}
const moreButton = it => h('button', { type: 'button', class: 'tile__more', draggable: 'false', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': t('tile.moreAria', { title: it.title }), 'data-more': it.id }, icon('more', 16));
function shortcutTile(s) {
  const mode = s.openMode || cfg().shortcuts.openMode;
  const main = h('a', { class: 'tile__main', href: s.url, title: s.title, draggable: 'false', 'data-id': s.id, 'data-mode': mode, 'aria-label': s.title + '（' + modeLabel(mode) + '）' }, avatar(s), h('span', { class: 'tile__name' }, s.title));
  if (mode !== 'current') { main.target = '_blank'; main.rel = 'noopener noreferrer'; }
  return h('div', { class: 'tile', role: 'listitem', draggable: 'false', 'data-id': s.id, 'data-type': 'shortcut' }, main, moreButton(s));
}
function folderTile(f) {
  const cover = h('span', { class: 'avatar avatar--folder', 'aria-hidden': 'true' });
  for (let i = 0; i < 4; i++) cover.append(f.items[i] ? avatar(f.items[i], 'avatar--mini') : h('span', { class: 'avatar avatar--mini avatar--slot' }));
  const main = h('button', { type: 'button', class: 'tile__main', title: f.title, draggable: 'false', 'data-id': f.id, 'aria-label': t('search.openFolder', { title: f.title }) + '，' + t('search.folderCount', { n: f.items.length }) }, cover, h('span', { class: 'tile__name' }, f.title));
  return h('div', { class: 'tile', role: 'listitem', draggable: 'false', 'data-id': f.id, 'data-type': 'folder' }, main, moreButton(f));
}
const emptyState = (title, text, showActions) => h('div', { class: 'empty' },
  h('span', { class: 'empty__art' }, icon('inbox', 48)),
  h('strong', null, title),
  h('span', null, text),
  showActions && h('div', { class: 'empty__actions' },
    h('button', { type: 'button', class: 'btn btn--primary btn--sm', onclick: () => openShortcutEditor(null, boardFolderId) }, icon('plus', 15), t('qs.addFirst')),
    h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => { if ($('#board') && $('#board').open) $('#board').close(); openSettings('data'); } }, icon('upload', 15), t('qs.importJson'))));

function renderGrid(grid, items, stagger, isFolderView) {
  const sc = cfg().shortcuts, avail = grid.clientWidth || 840;
  const cols = Math.min(sc.cols, Math.max(2, Math.floor(avail / (sc.iconSize + 36))));
  const placement = !isFolderView && (sc.placement === 'grid' || sc.placement === 'free') ? sc.placement : 'auto';
  const cellH = sc.iconSize + (sc.showNames ? 50 : 28) + Math.round(sc.gap * 0.5);

  grid.dataset.placement = placement;
  grid.dataset.cols = String(cols);
  grid.dataset.cellH = String(cellH);
  grid.style.setProperty('--cols', cols);
  grid.style.setProperty('--cell-h', cellH + 'px');
  grid.classList.toggle('no-names', !sc.showNames);
  grid.classList.toggle('is-stagger', !!stagger && placement === 'auto');
  grid.classList.toggle('grid--grid', placement === 'grid');
  grid.classList.toggle('grid--show-grid', placement === 'grid' && sc.showGrid !== false);
  grid.classList.toggle('grid--free', placement === 'free');
  applyShortcutTypography(grid);

  const frag = document.createDocumentFragment();
  if (!items.length) {
    frag.append(emptyState(t('board.emptyTitle'), t('board.emptyText'), !isFolderView));
    grid.replaceChildren(frag);
    return;
  }

  if (placement === 'grid') {
    const resolved = resolveGridPositions(items, cols);
    const totalRows = Math.max(resolved.rows + 1, 3);
    grid.dataset.rows = String(totalRows);
    grid.style.setProperty('--grid-rows', totalRows);
    items.forEach(it => {
      const tile = it.type === 'folder' ? folderTile(it) : shortcutTile(it);
      const pos = resolved.map[it.id] || { col: 0, row: 0 };
      tile.style.gridColumn = String(pos.col + 1);
      tile.style.gridRow = String(pos.row + 1);
      tile.dataset.col = String(pos.col);
      tile.dataset.row = String(pos.row);
      frag.append(tile);
    });
  } else if (placement === 'free') {
    const resolved = resolveFreePositions(items, cols);
    const minH = Math.max(320, Math.ceil(items.length / cols) * (cellH + sc.gap) + 96);
    grid.style.setProperty('--free-h', minH + 'px');
    items.forEach(it => {
      const tile = it.type === 'folder' ? folderTile(it) : shortcutTile(it);
      const pos = resolved.map[it.id] || { x: 0.5, y: 0.5 };
      tile.style.setProperty('--tx', pos.x);
      tile.style.setProperty('--ty', pos.y);
      frag.append(tile);
    });
  } else {
    items.forEach((it, idx) => {
      const tile = it.type === 'folder' ? folderTile(it) : shortcutTile(it);
      if (stagger && !SUPPORTS_SIBLING_INDEX) tile.style.setProperty('--sibling-index', Math.min(idx + 1, 14));
      frag.append(tile);
    });
  }
  grid.replaceChildren(frag);
}
function renderShortcuts() {
  const home = $('#home-grid');
  if (!home) return;
  const sc = cfg().shortcuts, root = document.documentElement;
  root.style.setProperty('--icon-size', sc.iconSize + 'px');
  root.style.setProperty('--icon-radius', sc.iconRadius + 'px');
  root.style.setProperty('--tile-gap', sc.gap + 'px');
  const wSc = $('#w-shortcuts');
  if (wSc) wSc.dataset.placement = sc.placement || 'auto';
  if (sc.mode === 'always') renderGrid(home, sc.items, false, false); else home.replaceChildren();
  renderBoard();
}
const activeGrid = () => ($('#board') && $('#board').open ? $('#board-grid') : cfg().shortcuts.mode === 'always' ? $('#home-grid') : null);

/* FLIP：记录旧位置 → 重新渲染 → 从旧位置播放到新位置（支持跳过已就位的元素） */
function captureRects(grid) { const m = new Map(); for (const tEl of $$('.tile', grid)) m.set(tEl.dataset.id, tEl.getBoundingClientRect()); return m; }
function playFlip(grid, before, addedIds, skipIds) {
  if (!grid || reduced()) return;
  const moveEase = flipEasing(), enterEase = popEasing();
  const moveDur = springEnabled() ? 420 : 300;
  for (const tEl of $$('.tile', grid)) {
    const id = tEl.dataset.id;
    if (skipIds && skipIds.includes(id)) continue;
    const was = before.get(id), now = tEl.getBoundingClientRect();
    if (was) {
      const dx = was.left - now.left, dy = was.top - now.top;
      if (Math.abs(dx) > 0.75 || Math.abs(dy) > 0.75) tEl.animate([{ translate: dx + 'px ' + dy + 'px' }, { translate: '0 0' }], { duration: moveDur, easing: moveEase });
    } else if (addedIds && addedIds.includes(id)) {
      tEl.animate([{ opacity: 0, scale: 0.78 }, { opacity: 1, scale: 1 }], { duration: 360, easing: enterEase });
    }
  }
}
function animateOut(tile) {
  if (reduced()) return Promise.resolve();
  const a = tile.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.78 }], { duration: 220, easing: EASE_OUT, fill: 'forwards' });
  return a.finished.then(() => {}, () => {});
}

let boardFolderId = null, boardOpener = null;
function openBoard(folderId) {
  const d = $('#board');
  if (!d) return;
  boardFolderId = folderId || null;
  boardOpener = document.activeElement;
  if (d.open) { renderBoard(true); return; }
  d.showModal();
  renderBoard(true);
  const first = $('#board-grid .tile__main') || $('#board-add');
  if (first) first.focus({ preventScroll: true });
}
function renderBoard(stagger) {
  const d = $('#board'); if (!d || !d.open) return;
  let folder = null;
  if (boardFolderId) { const f = findItem(boardFolderId); folder = f && f.item.type === 'folder' ? f.item : null; }
  if (!folder) boardFolderId = null;
  const items = folder ? folder.items : cfg().shortcuts.items;
  $('#board-back').hidden = !folder;
  $('#board-title').textContent = folder ? folder.title : t('board.title');
  $('#board-count').textContent = t('board.count', { n: items.length });
  renderGrid($('#board-grid'), items, stagger, !!folder);
}
function notice(text, action) {
  const foot = $('#board-foot');
  if (!foot) return;
  foot.hidden = false;
  setTimeout(() => {
    $('#board-notice').textContent = text;
    const b = $('#board-undo'); b.hidden = !action; b.onclick = action ? action.run : null;
  }, 30);
}
function hideNotice() {
  const foot = $('#board-foot');
  if (!foot) return;
  foot.hidden = true; $('#board-notice').textContent = ''; $('#board-undo').onclick = null;
}

/* 撤销：记录一次破坏性/整理操作前的快捷方式快照 */
let undo = null;
function snapshot() { undo = { items: clone(cfg().shortcuts.items), revision: state.revision }; }
function showUndo(text) { if ($('#board') && $('#board').open) notice(text, { run: undoLast }); else toast(text, { action: t('board.undo'), onAction: undoLast }); }
async function undoLast() {
  if (!undo) return;
  if (state.revision !== undo.revision + 1) {
    const ok = await confirmDialog({ title: '撤销上一步？', text: '此后还有其他修改，撤销会一并丢弃这些修改。', actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'ok', label: t('board.undo'), kind: 'danger' }] });
    if (ok !== 'ok') return;
  }
  const grid = activeGrid(), before = grid ? captureRects(grid) : null, items = undo.items;
  undo = null;
  commit(c => { c.shortcuts.items = items; });
  if (before) playFlip(grid, before);
  focusInGrid(null);
  hideNotice();
  if (($('#settings') && $('#settings').open) || document.documentElement.dataset.page === 'options') {
    setStatus($('#import-status'), '已撤销，快捷方式恢复到操作之前。', 'ok');
  }
  announce('已撤销');
}

/* 拖拽移动：屏蔽浏览器原生链接/图片拖拽，rAF 合并位移 + 脏检查，杜绝自由模式松手重播动画 */
function attachGridDnD(grid) {
  let st = null;
  const end = e => {
    if (!st || e.pointerId !== st.pid) return;
    const s = st; st = null;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    if (s.active) {
      const cancelled = e.type !== 'pointerup';
      if (!cancelled) {
        s.tile.style.translate = (e.clientX - s.x0) + 'px ' + (e.clientY - s.y0) + 'px';
        updateDrag(s, e.clientX, e.clientY, grid);
      }
      endDrag(s, grid, cancelled);
    }
  };
  grid.addEventListener('dragstart', e => e.preventDefault());
  grid.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.tile__more')) return;
    const tile = e.target.closest('.tile'); if (!tile) return;
    st = {
      tile, main: $('.tile__main', tile), id: tile.dataset.id, type: tile.dataset.type,
      x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastY: e.clientY,
      pid: e.pointerId, active: false, raf: 0, rects: null, target: null,
      lastKey: '', overEl: null, back: null, dropCell: null,
    };
  });
  grid.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.pid) return;
    st.lastX = e.clientX; st.lastY = e.clientY;
    const dx = st.lastX - st.x0, dy = st.lastY - st.y0;
    if (!st.active) {
      if (Math.hypot(dx, dy) < 5) return;
      beginDrag(st, grid);
      st.tile.style.translate = dx + 'px ' + dy + 'px';
      updateDrag(st, st.lastX, st.lastY, grid);
      return;
    }
    if (!st.raf) {
      st.raf = requestAnimationFrame(() => {
        if (!st) return;
        st.raf = 0;
        const rx = st.lastX - st.x0, ry = st.lastY - st.y0;
        st.tile.style.translate = rx + 'px ' + ry + 'px';
        updateDrag(st, st.lastX, st.lastY, grid);
      });
    }
  });
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
  grid.addEventListener('lostpointercapture', end);
}
function beginDrag(st, grid) {
  st.active = true;
  st.placement = grid.dataset.placement || 'auto';
  st.cols = Number(grid.dataset.cols) || 6;
  st.cellH = Number(grid.dataset.cellH) || 104;
  st.rows = Number(grid.dataset.rows) || 3;
  st.gridRect = grid.getBoundingClientRect();
  st.slot = st.tile.getBoundingClientRect();
  st.rects = $$('.tile', grid).filter(tEl => tEl !== st.tile).map(tEl => ({ id: tEl.dataset.id, type: tEl.dataset.type, el: tEl, r: tEl.getBoundingClientRect() }));
  const back = $('#board-back');
  st.back = back && !back.hidden ? back.getBoundingClientRect() : null;
  grid.classList.add('is-sorting');
  document.body.classList.add('is-dragging');
  st.tile.classList.add('is-dragging');
  if (st.placement === 'grid') {
    st.dropCell = h('div', { class: 'grid__drop-cell', 'aria-hidden': 'true' });
    st.dropCell.hidden = true;
    grid.append(st.dropCell);
  }
  try { st.tile.setPointerCapture(st.pid); } catch (e) { /* 指针已释放时忽略 */ }
}
const inRect = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
function updateDrag(st, x, y, grid) {
  const back = $('#board-back');
  let over = null, best = Infinity;
  for (const c of st.rects) {
    const d = Math.hypot(x - (c.r.left + c.r.width / 2), y - (c.r.top + c.r.height / 2));
    if (d < best) { best = d; over = c; }
  }

  let nextOverEl = null, nextBackOn = false, nextTarget = null, key = '';
  let mx = -99, my = 0, mh = 0, mo = 0;

  if (st.back && inRect(st.back, x, y)) {
    nextTarget = { kind: 'root' }; nextBackOn = true; key = 'root';
  } else if (st.type === 'shortcut' && over && over.type === 'folder' && inRect(over.r, x, y)) {
    nextTarget = { kind: 'into', folderId: over.id }; nextOverEl = over.el; key = 'into:' + over.id;
  } else if (st.placement === 'grid') {
    const gr = st.gridRect;
    const colW = Math.max(1, gr.width / st.cols);
    const col = clamp(Math.floor((x - gr.left) / colW), 0, st.cols - 1);
    const row = clamp(Math.floor((y - gr.top) / Math.max(1, st.cellH)), 0, Math.max(st.rows + 1, 8));
    nextTarget = { kind: 'grid-cell', col, row };
    key = 'cell:' + col + ':' + row;
  } else if (st.placement === 'free') {
    const gr = st.gridRect;
    const cx = st.slot.left + st.slot.width / 2 + (x - st.x0);
    const cy = st.slot.top + st.slot.height / 2 + (y - st.y0);
    const nx = clamp((cx - gr.left) / Math.max(1, gr.width), 0.06, 0.94);
    const ny = clamp((cy - gr.top) / Math.max(1, gr.height), 0.06, 0.94);
    nextTarget = { kind: 'free-pos', x: nx, y: ny };
    key = 'free';
  } else if (over) {
    const before = x < over.r.left + over.r.width / 2;
    nextTarget = { kind: before ? 'before' : 'after', id: over.id };
    mx = before ? over.r.left - 5 : over.r.right + 5; my = over.r.top + 10; mh = over.r.height - 20; mo = 1;
    key = (before ? 'b:' : 'a:') + over.id;
  }

  st.target = nextTarget;
  if (key === st.lastKey) return;
  st.lastKey = key;

  if (st.overEl && st.overEl !== nextOverEl) st.overEl.classList.remove('is-drop-target');
  if (nextOverEl) nextOverEl.classList.add('is-drop-target');
  st.overEl = nextOverEl;
  if (back) back.classList.toggle('is-drop-target', nextBackOn);

  if (st.dropCell) {
    if (nextTarget && nextTarget.kind === 'grid-cell') {
      st.dropCell.style.setProperty('--drop-col', nextTarget.col + 1);
      st.dropCell.style.setProperty('--drop-row', nextTarget.row + 1);
      st.dropCell.hidden = false;
    } else {
      st.dropCell.hidden = true;
    }
  }
  if (st.placement === 'auto') {
    grid.style.setProperty('--drop-x', mx + 'px'); grid.style.setProperty('--drop-y', my + 'px');
    grid.style.setProperty('--drop-h', mh + 'px'); grid.style.setProperty('--drop-o', String(mo));
  }
}
function endDrag(st, grid, cancelled) {
  /* 先记录松手瞬间磁贴真实视觉坐标，避免 FLIP 从拖拽起点重播动画 */
  const droppedRect = st.tile.getBoundingClientRect();
  try { st.tile.releasePointerCapture(st.pid); } catch (e) { /* 已释放 */ }
  if (st.dropCell) { st.dropCell.remove(); st.dropCell = null; }
  st.tile.classList.remove('is-dragging');
  st.tile.style.translate = '';
  grid.classList.remove('is-sorting');
  document.body.classList.remove('is-dragging');
  if (st.overEl) st.overEl.classList.remove('is-drop-target');
  if ($('#board-back')) $('#board-back').classList.remove('is-drop-target');
  const tgt = st.target;
  if (!tgt || cancelled) return;
  const before = new Map(st.rects.map(c => [c.id, c.r]));
  before.set(st.id, droppedRect);
  if (applyMove(st.id, tgt, st.cols)) {
    grid._noClickUntil = performance.now() + 320;
    /* 自由放置松手即已停在目标点，不重播补间；网格/自动仅对残余微调与被交换兄弟播放轻快 FLIP */
    if (tgt.kind !== 'free-pos') playFlip(grid, before);
    focusInGrid(st.id);
  }
}
function applyMove(id, tgt, cols) {
  const found = findItem(id); if (!found) return false;
  const item = found.item;
  if (tgt.kind === 'grid-cell') {
    commit(c => { c.shortcuts.items = placeItemInGrid(c.shortcuts.items, id, tgt.col, tgt.row, cols || c.shortcuts.cols); });
    announce('「' + item.title + '」已移动到第 ' + (tgt.row + 1) + ' 行第 ' + (tgt.col + 1) + ' 列');
    return true;
  }
  if (tgt.kind === 'free-pos') {
    commit(c => { c.shortcuts.items = placeItemFree(c.shortcuts.items, id, tgt.x, tgt.y, cols || c.shortcuts.cols); });
    announce('「' + item.title + '」已移动到新位置');
    return true;
  }
  if (tgt.kind === 'into') {
    const f = findItem(tgt.folderId);
    if (item.type === 'folder' || !f || f.item.type !== 'folder' || f.item === item) return false;
    commit(c => {
      const a = findItem(id, c.shortcuts.items), b = findItem(tgt.folderId, c.shortcuts.items);
      if (!a || !b) return;
      a.list.splice(a.index, 1);
      delete a.item.pos;
      b.item.items.push(a.item);
    });
    announce('已移到文件夹“' + f.item.title + '”');
    return true;
  }
  if (tgt.kind === 'root') {
    if (!found.folder) return false;
    commit(c => { const a = findItem(id, c.shortcuts.items); if (!a) return; a.list.splice(a.index, 1); c.shortcuts.items.push(a.item); });
    announce('已移回首页');
    return true;
  }
  const ref = findItem(tgt.id);
  if (!ref || ref.list !== found.list || tgt.id === id) return false;
  let to = ref.index + (tgt.kind === 'after' ? 1 : 0);
  if (to > found.index) to--;
  if (to === found.index) return false;
  commit(c => { const a = findItem(id, c.shortcuts.items); if (!a) return; const [x] = a.list.splice(a.index, 1); a.list.splice(to, 0, x); });
  announce('“' + item.title + '”移到第 ' + (to + 1) + ' 位');
  return true;
}
function stepItem(found, dir) {
  const grid = activeGrid(); if (!grid || !found) return;
  const { list, index, item } = found, j = index + dir;
  if (j < 0 || j >= list.length) { announce('“' + item.title + '”已在' + (dir < 0 ? '第一' : '最后一') + '位'); return; }
  const before = captureRects(grid);
  commit(c => { const a = findItem(item.id, c.shortcuts.items); if (!a) return; const [x] = a.list.splice(a.index, 1); a.list.splice(j, 0, x); });
  playFlip(grid, before);
  announce('“' + item.title + '”移到第 ' + (j + 1) + ' 位');
  const tileBtn = $('.tile[data-id="' + CSS.escape(item.id) + '"] .tile__main', grid);
  if (tileBtn) tileBtn.focus({ preventScroll: true });
}
async function deleteItem(found) {
  if (!found) return;
  const item = found.item, grid = activeGrid();
  const next = found.list[found.index + 1] || found.list[found.index - 1];
  if (item.type === 'folder' && item.items.length) {
    const choice = await confirmDialog({
      title: '删除文件夹“' + item.title + '”？',
      text: '里面有 ' + item.items.length + ' 个快捷方式。',
      actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'keep', label: '移回首页', kind: 'primary' }, { value: 'purge', label: '连同成员删除', kind: 'danger' }],
    });
    if (choice !== 'keep' && choice !== 'purge') return;
    const before = grid ? captureRects(grid) : null;
    snapshot();
    commit(c => { const f = findItem(item.id, c.shortcuts.items); if (!f) return; const kids = choice === 'keep' ? f.item.items : []; f.list.splice(f.index, 1); if (kids.length) c.shortcuts.items.push(...kids); });
    pruneUnusedAssets(cfg());
    if (before) playFlip(grid, before);
    focusInGrid(next ? next.id : null);
    showUndo('已删除文件夹“' + item.title + '”' + (choice === 'keep' ? '，成员已移回首页' : '及其成员'));
    return;
  }
  const before = grid ? captureRects(grid) : null;
  const tile = grid ? $('.tile[data-id="' + CSS.escape(item.id) + '"]', grid) : null;
  snapshot();
  if (tile) await animateOut(tile);
  commit(c => { const f = findItem(item.id, c.shortcuts.items); if (f) f.list.splice(f.index, 1); });
  pruneUnusedAssets(cfg());
  if (before) playFlip(grid, before);
  focusInGrid(next ? next.id : null);
  showUndo('已删除“' + item.title + '”');
}
function tileAction(act, id) {
  const found = findItem(id); if (!found) return;
  const it = found.item;
  if (act === 'open') { if (it.type === 'folder') openFolder(it.id); else openUrl(it.url, it.openMode || cfg().shortcuts.openMode); }
  else if (act === 'open-new') openUrl(it.url, 'new');
  else if (act === 'edit') { if (it.type === 'folder') openFolderEditor(it); else openShortcutEditor(it, found.folder ? found.folder.id : null); }
  else if (act === 'refresh-icon') refreshShortcutIconUI(it);
  else if (act === 'duplicate') {
    const grid = activeGrid(), before = grid ? captureRects(grid) : null;
    const copy = Object.assign({}, clone(it), { id: uid(), title: (it.title + ' 副本').slice(0, LIMITS.title) });
    delete copy.pos;
    commit(c => { const a = findItem(id, c.shortcuts.items); if (a) a.list.splice(a.index + 1, 0, copy); });
    if (before) playFlip(grid, before, [copy.id]);
    announce('已复制“' + it.title + '”');
  }
  else if (act === 'back') stepItem(found, -1);
  else if (act === 'forward') stepItem(found, 1);
  else if (act === 'delete') deleteItem(found);
}
function openFolder(id) { boardFolderId = id; renderBoard(true); const first = $('#board-grid .tile__main'); if (first) first.focus({ preventScroll: true }); }
function bindGrid(grid) {
  grid.addEventListener('click', e => {
    if (performance.now() < (grid._noClickUntil || 0)) { e.preventDefault(); e.stopPropagation(); return; }
    const more = e.target.closest('.tile__more');
    if (more) { openTileMenu(more, e.detail === 0); return; }
    const main = e.target.closest('.tile__main'); if (!main) return;
    const found = findItem(main.dataset.id); if (!found) return;
    if (found.item.type === 'folder') { if (grid.id === 'board-grid') openFolder(found.item.id); else openBoard(found.item.id); }
    else if (main.dataset.mode === 'background') {
      e.preventDefault();
      openUrl(found.item.url, 'background');
    }
  });
  grid.addEventListener('contextmenu', e => {
    const tile = e.target.closest('.tile'); if (!tile) return;
    e.preventDefault();
    openTileMenu($('.tile__more', tile), false);
  });
  attachGridDnD(grid);
}
