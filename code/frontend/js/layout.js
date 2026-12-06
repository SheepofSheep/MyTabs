'use strict';

/* ════════════ 14. 布局与编辑模式 ════════════ */
const WIDGETS = ['clock', 'search', 'shortcuts'].map(key => ({ key, el: $('#w-' + key) }));
const effPos = { clock: { x: 0.5, y: 0.3 }, search: { x: 0.5, y: 0.5 }, shortcuts: { x: 0.5, y: 0.78 } };
const widgetVisible = key => { const c = cfg(); return key === 'search' ? c.search.show : key === 'clock' ? c.clock.show : c.shortcuts.mode === 'always'; };
/* 位置用舞台内的相对坐标保存；窗口变化后把组件夹回可见范围内 */
function applyLayout() {
  const sr = $('#stage').getBoundingClientRect();
  for (const w of WIDGETS) {
    const vis = widgetVisible(w.key), p = cfg().layout[w.key];
    w.el.hidden = !vis; w.el.style.zIndex = String(p.z);
    if (vis) { w.el.style.setProperty('--x', p.x); w.el.style.setProperty('--y', p.y); }
  }
  if (!sr.width || !sr.height) return;
  for (const w of WIDGETS) {
    if (w.el.hidden) continue;
    const r = w.el.getBoundingClientRect(); if (!r.width) continue;
    const hw = r.width / 2, hh = r.height / 2, pad = 12;
    const cx = clamp(r.left + hw - sr.left, Math.min(hw + pad, sr.width / 2), Math.max(sr.width - hw - pad, sr.width / 2));
    const cy = clamp(r.top + hh - sr.top, Math.min(hh + pad, sr.height / 2), Math.max(sr.height - hh - pad, sr.height / 2));
    const x = cx / sr.width, y = cy / sr.height;
    effPos[w.key] = { x, y };
    w.el.style.setProperty('--x', x.toFixed(4)); w.el.style.setProperty('--y', y.toFixed(4));
  }
}
function placeClock(c) {
  const h = $('#stage').getBoundingClientRect().height || 720;
  const sh = ($('#w-search').getBoundingClientRect().height || 56) / 2, ch = ($('#w-clock').getBoundingClientRect().height || 132) / 2;
  c.layout.clock.x = c.layout.search.x;
  c.layout.clock.y = clamp(c.layout.search.y + (c.clock.position === 'above' ? -1 : 1) * (sh + ch + 28) / h, 0, 1);
}
function placeShortcuts(c) {
  const h = $('#stage').getBoundingClientRect().height || 720;
  const sh = ($('#w-search').getBoundingClientRect().height || 56) / 2;
  const gh = ($('#w-shortcuts').getBoundingClientRect().height || (c.shortcuts.iconSize * 2 + 80)) / 2;
  c.layout.shortcuts.x = c.layout.search.x;
  c.layout.shortcuts.y = clamp(c.layout.search.y + (sh + gh + 32) / h, 0, 1);
}
function applyPreset(id) {
  const p = LAYOUT_PRESETS[id]; if (!p) return;
  commit(c => {
    c.layout.preset = id; c.clock.show = p.clock; c.clock.showDate = p.date; c.shortcuts.mode = p.shortcuts;
    c.layout.search = { x: 0.5, y: 0.5, z: 1 };
    placeClock(c); placeShortcuts(c);
  });
  announce('布局：' + p.name);
}

let editMode = false, editSnap = true;
function setEditMode(on) {
  editMode = on;
  document.documentElement.dataset.edit = on ? 'true' : 'false';
  $('#editbar').hidden = !on;
  $('#guides').dataset.v = 'false'; $('#guides').dataset.h = 'false';
  for (const w of WIDGETS) { $('.widget__body', w.el).toggleAttribute('inert', on); w.el.tabIndex = on ? 0 : -1; w.el.classList.remove('is-dragging'); }
  if (on) { const first = WIDGETS.find(w => !w.el.hidden); if (first) first.el.focus({ preventScroll: true }); announce('已进入布局编辑。拖动组件，或选中后用方向键移动；按 Esc 完成。'); }
  else announce('已退出布局编辑。');
}
function editPos(cx, cy, sr, key) {
  let x = cx / sr.width, y = cy / sr.height, v = false, h = false;
  if (editSnap) {
    const xs = [0.5], ys = [0.5];
    for (const o of WIDGETS) if (o.key !== key && !o.el.hidden) { xs.push(effPos[o.key].x); ys.push(effPos[o.key].y); }
    const snap = (val, cands, size) => { for (const c of cands) if (Math.abs((val - c) * size) < 10) return c; return null; };
    const sx = snap(x, xs, sr.width), sy = snap(y, ys, sr.height);
    if (sx != null) { x = sx; v = true; } else x = Math.round(x * 24) / 24;
    if (sy != null) { y = sy; h = true; } else y = Math.round(y * 24) / 24;
  }
  x = clamp(x, 0, 1); y = clamp(y, 0, 1);
  const g = $('#guides');
  g.dataset.v = String(v); g.dataset.h = String(h);
  g.style.setProperty('--gx', (x * sr.width) + 'px'); g.style.setProperty('--gy', (y * sr.height) + 'px');
  return { x, y };
}
for (const w of WIDGETS) {
  w.el.addEventListener('pointerdown', e => {
    if (!editMode || e.button !== 0 || e.target.closest('.resize')) return;
    const sr = $('#stage').getBoundingClientRect(), r = w.el.getBoundingClientRect();
    const offX = e.clientX - (r.left + r.width / 2), offY = e.clientY - (r.top + r.height / 2), start = effPos[w.key];
    let pos = { x: start.x, y: start.y };
    w.el.setPointerCapture(e.pointerId);
    w.el.classList.add('is-dragging');
    w.el.focus({ preventScroll: true });
    const move = ev => { if (ev.pointerId !== e.pointerId) return; pos = editPos(ev.clientX - offX - sr.left, ev.clientY - offY - sr.top, sr, w.key); w.el.style.setProperty('--x', pos.x.toFixed(4)); w.el.style.setProperty('--y', pos.y.toFixed(4)); };
    const up = ev => {
      if (ev.pointerId !== e.pointerId) return;
      w.el.removeEventListener('pointermove', move); w.el.removeEventListener('pointerup', up); w.el.removeEventListener('pointercancel', up);
      w.el.classList.remove('is-dragging');
      $('#guides').dataset.v = 'false'; $('#guides').dataset.h = 'false';
      if (Math.abs(pos.x - start.x) > 1e-4 || Math.abs(pos.y - start.y) > 1e-4) commit(c => { c.layout[w.key].x = +pos.x.toFixed(4); c.layout[w.key].y = +pos.y.toFixed(4); });
    };
    w.el.addEventListener('pointermove', move); w.el.addEventListener('pointerup', up); w.el.addEventListener('pointercancel', up);
  });
  w.el.addEventListener('keydown', e => {
    if (!editMode) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = effPos[w.key];
    commit(c => { c.layout[w.key].x = clamp(+(p.x + d[0]).toFixed(4), 0, 1); c.layout[w.key].y = clamp(+(p.y + d[1]).toFixed(4), 0, 1); });
  });
}
$('.resize').addEventListener('pointerdown', e => {
  if (!editMode || e.button !== 0) return;
  e.stopPropagation();
  const handle = e.currentTarget, box = $('#w-search'), x0 = e.clientX, w0 = box.getBoundingClientRect().width;
  let nw = Math.round(w0);
  handle.setPointerCapture(e.pointerId);
  const move = ev => { if (ev.pointerId !== e.pointerId) return; nw = clamp(Math.round(w0 + (ev.clientX - x0) * 2), 320, 1200); document.documentElement.style.setProperty('--search-w', nw + 'px'); };
  const up = ev => {
    if (ev.pointerId !== e.pointerId) return;
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
    if (nw !== cfg().search.width) commit(c => { c.search.width = nw; });
  };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
});
function shiftLayer(dir) {
  const w = document.activeElement && document.activeElement.closest('.widget');
  if (!w) return;
  const key = w.dataset.widget;
  commit(c => { c.layout[key].z = clamp(c.layout[key].z + dir, 0, 5); });
  w.focus({ preventScroll: true });
}
