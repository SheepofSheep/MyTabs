'use strict';

const PureDeps = typeof window === 'undefined' ? {
  SCHEMA_VERSION: 1,
  OPEN_MODES: ['current', 'new', 'background'],
  ENGINE_DEFAULTS: [
  { id: 'bing', name: '必应', glyph: '必', prefix: null, searchUrl: 'https://www.bing.com/search?q={query}', enabled: true, openMode: 'new' },
  { id: 'google', name: 'Google', glyph: 'G', prefix: 'g', searchUrl: 'https://www.google.com/search?q={query}', enabled: true, openMode: 'new' },
  { id: 'baidu', name: '百度', glyph: '百', prefix: 'bd', searchUrl: 'https://www.baidu.com/s?wd={query}', enabled: true, openMode: 'new' },
  { id: 'github', name: 'GitHub', glyph: 'Gh', prefix: 'gh', searchUrl: 'https://github.com/search?q={query}', enabled: true, openMode: 'new' },
  { id: 'bilibili', name: 'B站', glyph: 'B', prefix: 'b', searchUrl: 'https://search.bilibili.com/all?keyword={query}', enabled: true, openMode: 'new' },
],
  SHORTCUT_DEFAULTS: [],
  ACCENTS: [
  { id: 'amber', name: '琥珀', color: '#f2a20c' }, { id: 'green', name: '信号绿', color: '#177a41' },
  { id: 'blue', name: '线路蓝', color: '#2f6fed' }, { id: 'vermilion', name: '朱红', color: '#c93a24' },
  { id: 'violet', name: '紫', color: '#6a4bd6' }, { id: 'teal', name: '青瓷', color: '#0d7a78' },
  { id: 'slate', name: '墨石', color: '#222c35' },
],
  WALLPAPERS: [
  { id: 'day', name: '昼' }, { id: 'dawn', name: '晨' }, { id: 'dusk', name: '暮' },
  { id: 'night', name: '夜' }, { id: 'mist', name: '岚' }, { id: 'sage', name: '苍苔' },
  { id: 'fog', name: '雾' }, { id: 'ink', name: '墨' },
],
  ACTIONS: [
  { id: null, label: '无（不绑定）' },
  { id: 'shortcuts.toggle', label: '显示 / 隐藏快捷方式' },
  { id: 'shortcuts.open', label: '打开快捷方式' },
  { id: 'settings.open', label: '打开设置' },
  { id: 'search.focus', label: '聚焦搜索框' },
  { id: 'wallpaper.next', label: '切换壁纸' },
  { id: 'theme.toggle', label: '切换主题' },
  { id: 'layout.edit', label: '进入布局编辑' },
],
  TRIGGERS: [
  { key: 'blankRightClick', label: '空白处右击', hint: '默认呼出快捷方式；留空后恢复浏览器原生菜单' },
  { key: 'blankClick', label: '空白处单击' },
  { key: 'blankDblClick', label: '空白处双击', hint: '与单击同时绑定时，单击会等待双击判定' },
  { key: 'blankMiddleClick', label: '空白处鼠标中键' },
  { key: 'keyFocus', label: '按键 /', hint: '页面内快捷键；焦点在输入框时不触发，不覆盖浏览器快捷键' },
  { key: 'keyShortcuts', label: '按键 S' },
  { key: 'keySettings', label: '按键 ,' },
  { key: 'keySettingsMod', label: '组合键 Ctrl + ,', hint: '打开设置；在搜索框聚焦时也有效' },
  { key: 'keyTheme', label: '按键 T' },
  { key: 'keyWallpaper', label: '按键 W' },
],
  clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  clone: v => JSON.parse(JSON.stringify(v)),
  isObj: v => v !== null && typeof v === 'object' && !Array.isArray(v),
  uid: () => globalThis.crypto.randomUUID(),
} : { SCHEMA_VERSION, OPEN_MODES, ENGINE_DEFAULTS, SHORTCUT_DEFAULTS, ACCENTS, WALLPAPERS, ACTIONS, TRIGGERS, clamp, clone, isObj, uid };


/* ════════════ 2. 网址校验与搜索路由（纯函数） ════════════ */
const LIMITS = { bytes: 2 * 1024 * 1024, urls: 5000, folders: 500, title: 120, url: 4096 };
/* 裸域名只认常见顶级域，避免把 node.js、v1.2 这类关键词当成网址 */
const TLDS = new Set(('com org net edu gov int mil io co ai app dev me cc tv fm gg sh to so xyz top info biz name pro mobi asia tel ' +
  'tech cloud online site store shop blog wiki page tools space live studio design art digital agency team group work world today news media video game games ' +
  'com.cn net.cn org.cn gov.cn edu.cn ac.cn co.uk org.uk co.jp ne.jp or.jp com.hk com.tw com.au co.kr com.sg com.br co.in').split(' '));

function validateUrl(raw) {
  if (typeof raw !== 'string') return '不是字符串';
  if (!raw) return '不能为空';
  if (raw.length > LIMITS.url) return '超过 ' + LIMITS.url + ' 字符';
  if (/[\u0000-\u001F\u007F]/.test(raw)) return '包含控制字符';
  if (!/^https?:\/\/[^\s]+$/i.test(raw)) return '必须是 http(s) 网址';
  let u; try { u = new URL(raw); } catch (e) { return '无法解析为网址'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '协议不受支持';
  if (!u.hostname) return '缺少主机名';
  if (u.username || u.password) return '不允许包含用户名或密码';
  return null;
}
const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return String(url); } };
const normalizeUrl = url => { try { return new URL(url).href; } catch (e) { return String(url); } };

function rootDomainOf(urlOrHost) {
  let host = String(urlOrHost).toLowerCase();
  if (host.includes('://')) {
    try { host = new URL(host).hostname; } catch { return ''; }
  }
  host = host.replace(/^www\./, '');
  if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return host;
  const labels = host.split('.'), suffix = labels.slice(-2).join('.');
  const multipart = ['com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn', 'ac.cn', 'co.uk', 'org.uk', 'co.jp', 'ne.jp', 'or.jp', 'com.hk', 'com.tw', 'com.au', 'co.kr', 'com.sg', 'com.br', 'com.in', 'com.mx', 'co.nz', 'co.za'];
  return labels.slice(multipart.includes(suffix) && labels.length >= 3 ? -3 : -2).join('.');
}
function validateFaviconTemplate(tpl) {
  if (typeof tpl !== 'string') return '模板必须是字符串';
  if (!tpl.trim()) return null;
  if (tpl.length > 512) return '模板不能超过 512 字符';
  if (/[\u0000-\u001F\u007F]/.test(tpl)) return '模板包含控制字符';
  if (!tpl.includes('{host}') && !tpl.includes('{url}')) return '模板必须包含 {host} 或 {url}';
  if (!/^https?:\/\//i.test(tpl)) return '模板必须使用固定的 http(s) 协议';
  return validateUrl(tpl.split('{host}').join('example.com').split('{url}').join(encodeURIComponent('https://example.com/')));
}
function buildFaviconTemplateUrl(tpl, pageUrl) {
  if (validateFaviconTemplate(tpl) || !tpl.trim() || validateUrl(pageUrl)) return null;
  const url = tpl.split('{host}').join(encodeURIComponent(new URL(pageUrl).hostname)).split('{url}').join(encodeURIComponent(pageUrl));
  return validateUrl(url) ? null : url;
}

function looksLikeDomain(input) {
  if (/\s/.test(input) || input.includes('@')) return false;
  let host = input.split(/[/?#]/)[0];
  const port = host.match(/^(.*):(\d{1,5})$/);
  if (port) { host = port[1]; if (Number(port[2]) > 65535) return false; }
  if (host === 'localhost') return true;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  let u; try { u = new URL('https://' + host); } catch (e) { return false; }
  const labels = u.hostname.split('.');
  if (labels.length < 2) return false;
  return TLDS.has(labels[labels.length - 1]) || TLDS.has(labels.slice(-2).join('.'));
}

/* 输入 → 去向。顺序：空 → 明确 URL → 裸域名 → 前缀+搜索词 → 默认/手动引擎 */
function routeInput(raw, engines, defaultId, manualId) {
  const input = String(raw || '').trim();
  if (!input) return { kind: 'empty' };
  if (/^https?:\/\//i.test(input)) {
    if (!validateUrl(input)) return { kind: 'url', url: input, host: hostOf(input) };
  } else if (looksLikeDomain(input)) {
    const url = 'https://' + input;
    if (!validateUrl(url)) return { kind: 'url', url, host: hostOf(url) };
  }
  const m = input.match(/^(\S+)\s+([\s\S]+)$/);
  if (m) {
    const p = m[1].toLowerCase();
    const byPrefix = engines.find(e => e.enabled && e.prefix && e.prefix.toLowerCase() === p);
    if (byPrefix) return { kind: 'search', engine: byPrefix, query: m[2].trim(), viaPrefix: true };
  }
  const engine = engines.find(e => e.id === manualId && e.enabled) || engines.find(e => e.id === defaultId) || engines[0];
  return { kind: 'search', engine, query: input, viaPrefix: false };
}

/* 模板必须含 {query}，协议为 http(s)，占位符不得进入主机名或凭据位置 */
function buildSearchUrl(tpl, query) {
  if (typeof tpl !== 'string' || !tpl.includes('{query}')) return null;
  const mark = 'q7f3a9c';
  let probe; try { probe = new URL(tpl.split('{query}').join(mark)); } catch (e) { return null; }
  if (probe.protocol !== 'http:' && probe.protocol !== 'https:') return null;
  if (probe.hostname.includes(mark) || probe.username || probe.password) return null;
  const url = tpl.split('{query}').join(encodeURIComponent(query));
  try { const u = new URL(url); return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null; } catch (e) { return null; }
}
function templateError(tpl) {
  if (typeof tpl !== 'string' || !tpl.trim()) return '不能为空';
  if (!tpl.includes('{query}')) return '必须包含 {query} 占位符';
  if (buildSearchUrl(tpl, 'test') === null) return '必须是 http(s) 地址，且占位符不能出现在主机名中';
  return null;
}

/* ════════════ 3. 快捷方式 JSON 迁移（shortcuts v1，纯函数） ════════════ */
/* 返回 { fatal } 表示整体拒绝；否则返回 entries（规范化后的项）与 errors（带 JSON Pointer） */
function parseImport(raw) {
  if (typeof raw !== 'string') return { fatal: '内容必须是 JSON 字符串' };
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > LIMITS.bytes) return { fatal: '内容超过 2 MiB 上限（当前 ' + (bytes / 1048576).toFixed(2) + ' MiB）' };
  let doc; try { doc = JSON.parse(raw); } catch (e) { return { fatal: '不是合法的 JSON：' + e.message }; }
  if (!PureDeps.isObj(doc)) return { fatal: '顶层必须是 JSON 对象' };
  if (hasUnsafeKeys(doc)) return { fatal: '包含不允许的原型字段' };
  const show = v => String(v).replace(/[\u0000-\u001F\u007F]/g, '?').slice(0, 40);
  for (const k of Object.keys(doc)) if (!['schemaVersion', 'type', 'items'].includes(k)) return { fatal: '顶层存在未知字段“' + show(k) + '”' };
  if (doc.schemaVersion !== 1) return { fatal: '不支持的 schemaVersion：' + show(doc.schemaVersion) + '（仅支持 1）' };
  if (doc.type !== 'shortcuts') return { fatal: 'type 必须是 "shortcuts"' };
  if (!Array.isArray(doc.items)) return { fatal: 'items 必须是数组' };

  const errors = [], entries = [], warnings = []; let urls = 0, folders = 0, n0 = 0;
  const ptr = k => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
  const unknown = (obj, allowed, base) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) errors.push({ ptr: base + '/' + ptr(k), msg: '未知字段' }); };
  const shortcut = (it, base) => {
    n0 = errors.length;
    if (!PureDeps.isObj(it)) { errors.push({ ptr: base, msg: '必须是对象' }); return null; }
    if (it.type !== 'shortcut') { errors.push({ ptr: base + '/type', msg: it.type === 'folder' ? '文件夹内不允许嵌套文件夹' : 'type 必须是 "shortcut"' }); return null; }
    unknown(it, ['type', 'title', 'url', 'iconUrl'], base);
    urls++;
    const ue = validateUrl(it.url);
    if (ue) { errors.push({ ptr: base + '/url', msg: ue }); return null; }
    let title = null;
    if (Object.prototype.hasOwnProperty.call(it, 'title')) {
      if (typeof it.title !== 'string') { errors.push({ ptr: base + '/title', msg: '必须是字符串' }); return null; }
      if (/[\u0000-\u001F\u007F]/.test(it.title)) { errors.push({ ptr: base + '/title', msg: '包含控制字符' }); return null; }
      if (it.title.length > LIMITS.title) { errors.push({ ptr: base + '/title', msg: '超过 ' + LIMITS.title + ' 字符' }); return null; }
      title = it.title.trim() || null;
    }
    const params = detectSuspiciousQuery(it.url);
    if (params.length) warnings.push({ ptr: base + '/url', params });
    let iconUrl = null;
    if (Object.prototype.hasOwnProperty.call(it, 'iconUrl')) { const ie = validateUrl(it.iconUrl); if (ie) { errors.push({ ptr: base + '/iconUrl', msg: ie }); return null; } iconUrl = it.iconUrl; }
    /* 带任何错误的项都不进入 entries：用户选择“仅导入有效项”时也不会混入 */
    return errors.length > n0 ? null : { type: 'shortcut', title, url: it.url, iconUrl };
  };
  doc.items.forEach((it, i) => {
    const base = '/items/' + i;
    if (!PureDeps.isObj(it)) { errors.push({ ptr: base, msg: '必须是对象' }); return; }
    if (it.type === 'folder') {
      const n1 = errors.length;
      unknown(it, ['type', 'title', 'items'], base);
      if (errors.length !== n1) return;
      const t = it.title;
      if (typeof t !== 'string' || !/\S/.test(t) || t.length > LIMITS.title || /[\u0000-\u001F\u007F]/.test(t)) { errors.push({ ptr: base + '/title', msg: '文件夹标题必须是非空字符串，最多 ' + LIMITS.title + ' 字符' }); return; }
      if (!Array.isArray(it.items)) { errors.push({ ptr: base + '/items', msg: '必须是数组' }); return; }
      folders++;
      const hadKids = it.items.length > 0, kids = [];
      it.items.forEach((k, j) => { const s = shortcut(k, base + '/items/' + j); if (s) kids.push(s); });
      /* 成员全部无效的文件夹不导入；本身为空的文件夹允许保留 */
      if (hadKids && !kids.length && errors.length > n1) return;
      entries.push({ type: 'folder', title: t.trim(), items: kids });
    } else if (it.type === 'shortcut') {
      const s = shortcut(it, base); if (s) entries.push(s);
    } else {
      errors.push({ ptr: base + '/type', msg: 'type 必须是 "shortcut" 或 "folder"' });
    }
  });
  if (urls > LIMITS.urls) return { fatal: '网址数量超过上限 ' + LIMITS.urls + '（当前 ' + urls + '）' };
  if (folders > LIMITS.folders) return { fatal: '文件夹数量超过上限 ' + LIMITS.folders + '（当前 ' + folders + '）' };
  return { entries, errors, warnings, stats: { urls, folders } };
}

/* 无副作用的导入计划：同收纳范围内按规范化 URL 去重，同名文件夹合并 */
function planImport(entries, current, mode) {
  const replace = mode === 'overwrite', ops = [], out = [], addedTitles = [];
  const rootUrls = new Set(replace ? [] : current.filter(x => x.type === 'shortcut').map(x => normalizeUrl(x.url)));
  const folders = new Map();
  if (!replace) for (const f of current.filter(x => x.type === 'folder')) folders.set(f.title.trim(), { current: f, urls: new Set(f.items.map(s => normalizeUrl(s.url))) });
  let newCount = 0, dupCount = 0, newFolderCount = 0, mergedFolderCount = 0;
  const folderCount = entries.filter(e => e.type === 'folder').length;
  for (const entry of entries) {
    if (entry.type === 'shortcut') {
      const url = normalizeUrl(entry.url);
      if (rootUrls.has(url)) { dupCount++; continue; }
      rootUrls.add(url); newCount++; addedTitles.push((entry.title || hostOf(entry.url)) + ' → 根级');
      if (replace) out.push(entry); else ops.push({ kind: 'add', entry });
      continue;
    }
    const title = entry.title.trim();
    let target = folders.get(title);
    if (!target) {
      const folder = { type: 'folder', title, items: [] };
      target = { added: folder, urls: new Set() }; folders.set(title, target); newFolderCount++;
      if (replace) out.push(folder); else ops.push({ kind: 'add', entry: folder });
    } else mergedFolderCount++;
    const adds = [];
    for (const shortcut of entry.items) {
      const url = normalizeUrl(shortcut.url);
      if (target.urls.has(url)) { dupCount++; continue; }
      target.urls.add(url); adds.push(shortcut); newCount++;
      addedTitles.push((shortcut.title || hostOf(shortcut.url)) + ' → ' + title);
    }
    if (target.added) target.added.items.push(...adds);
    else if (adds.length) ops.push({ kind: 'merge', title, adds });
  }
  return { replace, entries: replace ? out : null, ops, newCount, dupCount, addedTitles, folderCount, newFolderCount, mergedFolderCount };
}

function applyPlan(plan, current) {
  const mk = e => ({ id: PureDeps.uid(), type: 'shortcut', title: e.title || hostOf(e.url), url: e.url, icon: e.iconUrl ? { kind: 'remote', ref: e.iconUrl } : { kind: 'auto' } });
  if (plan.replace) return plan.entries.map(e => e.type === 'folder' ? { id: PureDeps.uid(), type: 'folder', title: e.title, items: e.items.map(mk) } : mk(e));
  const out = PureDeps.clone(current);
  for (const op of plan.ops) {
    if (op.kind === 'add') out.push(op.entry.type === 'folder' ? { id: PureDeps.uid(), type: 'folder', title: op.entry.title, items: op.entry.items.map(mk) } : mk(op.entry));
    else { const f = out.find(x => x.type === 'folder' && x.title.trim() === op.title); if (f) f.items.push(...op.adds.map(mk)); }
  }
  return out;
}

function exportShortcuts(items) {
  const one = s => { const o = { type: 'shortcut', title: s.title, url: s.url }; if (s.icon && s.icon.kind === 'remote' && s.icon.ref) o.iconUrl = s.icon.ref; return o; };
  return { schemaVersion: 1, type: 'shortcuts', items: items.map(it => it.type === 'folder' ? { type: 'folder', title: it.title, items: it.items.map(one) } : one(it)) };
}

function hexToRgb(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return { r: 17, g: 19, b: 22 };
  const value = parseInt(hex.slice(1), 16);
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255 };
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(value => Math.round(PureDeps.clamp(Number(value) || 0, 0, 255)).toString(16).padStart(2, '0')).join('');
}
function contrastStrokeForHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  const [red, green, blue] = [r, g, b].map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.42 ? '#111316' : '#ffffff';
}

/* 固定位置先占位，未定位与冲突项再按行补空位，缩窄列数时保持顺序稳定。 */
function resolveGridPositions(items, cols) {
  cols = PureDeps.clamp(Math.round(Number(cols) || 6), 2, 12);
  const positions = new Map(), occupied = new Set();
  let maxRow = -1;
  for (const item of items) {
    if (!item.pos || !Number.isInteger(item.pos.col) || !Number.isInteger(item.pos.row)) continue;
    const col = PureDeps.clamp(item.pos.col, 0, cols - 1), row = PureDeps.clamp(item.pos.row, 0, 99);
    const cell = row * cols + col;
    if (occupied.has(cell)) continue;
    positions.set(item.id, { col, row }); occupied.add(cell); maxRow = Math.max(maxRow, row);
  }
  let cell = 0;
  for (const item of items) {
    if (positions.has(item.id)) continue;
    while (occupied.has(cell)) cell++;
    const col = cell % cols, row = Math.floor(cell / cols);
    positions.set(item.id, { col, row }); occupied.add(cell); maxRow = Math.max(maxRow, row);
  }
  return { map: Object.fromEntries(positions), rows: Math.max(1, maxRow + 1), cols };
}
function placeItemInGrid(items, id, targetCol, targetRow, cols) {
  const out = PureDeps.clone(items), item = out.find(entry => entry.id === id);
  if (!item) return out;
  const layout = resolveGridPositions(items, cols);
  const col = PureDeps.clamp(Math.round(Number(targetCol) || 0), 0, layout.cols - 1);
  const row = PureDeps.clamp(Math.round(Number(targetRow) || 0), 0, 99);
  const previous = layout.map[id];
  for (const entry of out) entry.pos = { ...entry.pos, ...layout.map[entry.id] };
  const sibling = out.find(entry => entry.id !== id && entry.pos.col === col && entry.pos.row === row);
  if (sibling) Object.assign(sibling.pos, previous);
  Object.assign(item.pos, { col, row });
  return out;
}
function resolveFreePositions(items, cols) {
  const layout = resolveGridPositions(items, cols);
  const positions = items.map(item => {
    if (item.pos && Number.isFinite(item.pos.x) && Number.isFinite(item.pos.y)) {
      return [item.id, { x: PureDeps.clamp(item.pos.x, 0.06, 0.94), y: PureDeps.clamp(item.pos.y, 0.06, 0.94) }];
    }
    const { col, row } = layout.map[item.id];
    return [item.id, { x: PureDeps.clamp((col + 0.5) / layout.cols, 0.06, 0.94), y: PureDeps.clamp((row + 0.5) / Math.max(layout.rows, 3), 0.08, 0.92) }];
  });
  return { map: Object.fromEntries(positions) };
}
function placeItemFree(items, id, x, y, cols) {
  const out = PureDeps.clone(items), layout = resolveFreePositions(items, cols);
  for (const item of out) {
    item.pos = { ...item.pos, ...layout.map[item.id] };
    if (item.id === id) {
      item.pos.x = +PureDeps.clamp(x, 0.06, 0.94).toFixed(4);
      item.pos.y = +PureDeps.clamp(y, 0.06, 0.94).toFixed(4);
    }
  }
  return out;
}
function tidyPositions(items) {
  const out = PureDeps.clone(items);
  for (const item of out) delete item.pos;
  return out;
}

/* ════════════ 4. 配置模型 ════════════ */
function defaultConfig() {
  return {
    schemaVersion: PureDeps.SCHEMA_VERSION,
    appearance: { locale: 'zh-CN', theme: 'system', accent: 'amber', motion: 'system', springMotion: true, surfaceStyle: 'glass', settingsEntry: 'search' },
    wallpaper: { kind: 'preset', preset: 'day', color: '#e8ecef', color2: '#cfd8e2', angle: 180, url: '', fit: 'cover', position: 'center', blur: 0, mask: 0.25, brightness: 100, onWall: 'auto' },
    clock: { show: false, showDate: false, hour12: false, seconds: false, dateFormat: 'long', position: 'above', font: 'sans' },
    search: { show: true, opacity: 100, width: 640, radius: 16, placeholder: '搜索，或输入网址', showEngine: true, engineDisplay: 'full', showGo: true, openMode: 'new' },
    engines: PureDeps.clone(PureDeps.ENGINE_DEFAULTS),
    defaultEngineId: 'bing',
    shortcuts: { mode: 'hidden', openMode: 'new', iconSize: 48, iconRadius: 14, gap: 16, cols: 6, showNames: true, placement: 'auto', showGrid: true, labelColorMode: 'auto', labelColor: '#111316', labelBold: false, labelStroke: 'none', labelShadow: false, iconSource: 'auto', thirdPartyFavicon: 'faviconim', customFaviconTemplate: '', originFetch: false, brandIcons: true, fallbackStyle: 'emblem', items: PureDeps.clone(PureDeps.SHORTCUT_DEFAULTS) },
    layout: { preset: 'minimal', search: { x: 0.5, y: 0.5, z: 1 }, clock: { x: 0.5, y: 0.3, z: 0 }, shortcuts: { x: 0.5, y: 0.78, z: 0 } },
    interactions: { blankClick: null, blankDblClick: null, blankRightClick: 'shortcuts.toggle', blankMiddleClick: null, keyFocus: 'search.focus', keyShortcuts: 'shortcuts.toggle', keySettings: 'settings.open', keySettingsMod: 'settings.open', keyTheme: 'theme.toggle', keyWallpaper: 'wallpaper.next' },
    extensions: {},
    hintDismissed: false,
    welcomeDismissed: false,
  };
}

/* 只接受默认值结构中已知的键与同类型值；显式 null 保留为 null */
function mergeConfig(def, raw) {
  if (raw === null || typeof raw !== 'object') return def;
  const out = {};
  for (const k of Object.keys(def)) out[k] = k === 'extensions' ? (PureDeps.isObj(raw[k]) ? sanitizeJsonData(raw[k]) : {}) : pick(def[k], Object.prototype.hasOwnProperty.call(raw, k) ? raw[k] : undefined);
  return out;
}
function pick(dv, rv) {
  /* 显式 null 不是缺失：可空字段（动作绑定、引擎前缀等）保留为 null，其余回退默认值 */
  if (rv === null) return typeof dv === 'string' || dv === null ? null : dv;
  if (dv === null) return typeof rv === 'string' ? rv.slice(0, 64) : null;
  if (typeof dv === 'boolean') return typeof rv === 'boolean' ? rv : dv;
  if (typeof dv === 'number') return typeof rv === 'number' && Number.isFinite(rv) ? rv : dv;
  if (typeof dv === 'string') return typeof rv === 'string' ? rv.slice(0, 4096) : dv;
  if (Array.isArray(dv)) return Array.isArray(rv) ? rv : dv;
  if (typeof dv === 'object') return mergeConfig(dv, rv);
  return dv;
}

function sanitizeItems(items) {
  if (!Array.isArray(items)) return PureDeps.clone(PureDeps.SHORTCUT_DEFAULTS);
  const out = [], ids = new Set();
  const newId = v => { let id = typeof v === 'string' && v ? v.slice(0, 64) : PureDeps.uid(); if (ids.has(id)) id = PureDeps.uid(); ids.add(id); return id; };
  const shortcut = s => {
    if (!PureDeps.isObj(s) || validateUrl(s.url)) return null;
    let icon = { kind: 'auto' };
    if (PureDeps.isObj(s.icon) && s.icon.kind === 'letter') icon = { kind: 'letter' };
    else if (PureDeps.isObj(s.icon) && s.icon.kind === 'remote' && !validateUrl(s.icon.ref)) icon = { kind: 'remote', ref: s.icon.ref };
    else if (PureDeps.isObj(s.icon) && s.icon.kind === 'asset' && /^icon-[a-zA-Z0-9_-]{4,80}$/.test(s.icon.ref)) icon = { kind: 'asset', ref: s.icon.ref };
    const title = (typeof s.title === 'string' ? s.title.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, LIMITS.title) : '') || hostOf(s.url);
    const o = { id: newId(s.id), type: 'shortcut', title, url: s.url, icon };
    if (PureDeps.OPEN_MODES.includes(s.openMode)) o.openMode = s.openMode;
    return o;
  };
  for (const it of items) {
    if (!PureDeps.isObj(it)) continue;
    let root;
    if (it.type === 'shortcut') root = shortcut(it);
    else if (it.type === 'folder') {
      const title = typeof it.title === 'string' ? it.title.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, LIMITS.title) : '';
      if (!title) continue;
      root = { id: newId(it.id), type: 'folder', title, items: Array.isArray(it.items) ? it.items.map(shortcut).filter(Boolean) : [] };
    }
    if (!root) continue;
    if (PureDeps.isObj(it.pos)) {
      const pos = {};
      if (Number.isInteger(it.pos.col) && it.pos.col >= 0 && it.pos.col <= 19) pos.col = it.pos.col;
      if (Number.isInteger(it.pos.row) && it.pos.row >= 0 && it.pos.row <= 99) pos.row = it.pos.row;
      for (const key of ['x', 'y']) if (Number.isFinite(it.pos[key])) pos[key] = +PureDeps.clamp(it.pos[key], 0.04, 0.96).toFixed(4);
      if (Object.keys(pos).length) root.pos = pos;
    }
    out.push(root);
  }
  return out;
}
function sanitizeEngines(list) {
  if (!Array.isArray(list)) return PureDeps.clone(PureDeps.ENGINE_DEFAULTS);
  const out = [], ids = new Set(), prefixes = new Set();
  for (const e of list) {
    if (!PureDeps.isObj(e)) continue;
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, 40) : '';
    const searchUrl = typeof e.searchUrl === 'string' ? e.searchUrl.trim().slice(0, 2048) : '';
    if (!name || templateError(searchUrl)) continue;
    let id = typeof e.id === 'string' && e.id ? e.id.slice(0, 64) : PureDeps.uid(); if (ids.has(id)) id = PureDeps.uid(); ids.add(id);
    let prefix = typeof e.prefix === 'string' ? e.prefix.trim() : null; if (prefix === '') prefix = null;
    if (prefix && (/\s/.test(prefix) || prefix.length > 16)) prefix = null;
    if (prefix) { const p = prefix.toLowerCase(); if (prefixes.has(p)) prefix = null; else prefixes.add(p); }
    const glyph = typeof e.glyph === 'string' && e.glyph.trim() ? [...e.glyph.trim()].slice(0, 2).join('') : '';
    out.push({ id, name, glyph, prefix, searchUrl, enabled: e.enabled !== false, openMode: PureDeps.OPEN_MODES.includes(e.openMode) ? e.openMode : 'new' });
  }
  return out.length ? out : PureDeps.clone(PureDeps.ENGINE_DEFAULTS);
}
function sanitizeConfig(c) {
  c = mergeConfig(defaultConfig(), c);
  c.welcomeDismissed = !!c.welcomeDismissed;
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const num = (v, a, b, d) => (Number.isFinite(Number(v)) ? PureDeps.clamp(Number(v), a, b) : d);
  c.appearance.locale = oneOf(c.appearance.locale, ['zh-CN', 'zh-TW', 'en'], 'zh-CN');
  c.appearance.theme = oneOf(c.appearance.theme, ['system', 'light', 'dark'], 'system');
  c.appearance.accent = oneOf(c.appearance.accent, PureDeps.ACCENTS.map(a => a.id), 'amber');
  c.appearance.motion = oneOf(c.appearance.motion, ['system', 'reduce'], 'system');
  c.appearance.springMotion = c.appearance.springMotion !== false;
  c.appearance.surfaceStyle = oneOf(c.appearance.surfaceStyle, ['glass', 'solid', 'outline'], 'glass');
  c.appearance.settingsEntry = oneOf(c.appearance.settingsEntry, ['search', 'corner', 'hidden'], 'search');
  const w = c.wallpaper;
  w.kind = oneOf(w.kind, ['preset', 'solid', 'gradient', 'local', 'remote'], 'preset');
  w.preset = oneOf(w.preset, PureDeps.WALLPAPERS.map(p => p.id), 'day');
  if (!/^#[0-9a-f]{6}$/i.test(w.color)) w.color = '#e8ecef';
  if (!/^#[0-9a-f]{6}$/i.test(w.color2)) w.color2 = '#cfd8e2';
  w.angle = Math.round(num(w.angle, 0, 360, 180));
  if (w.url && validateWallpaperUrl(w.url)) w.url = '';
  w.position = oneOf(w.position, ['top left', 'top', 'top right', 'left', 'center', 'right', 'bottom left', 'bottom', 'bottom right'], 'center');
  w.fit = oneOf(w.fit, ['cover', 'contain', 'fill', 'none'], 'cover');
  w.blur = num(w.blur, 0, 24, 0); w.mask = num(w.mask, 0, 0.8, 0.25); w.brightness = num(w.brightness, 40, 140, 100);
  w.onWall = oneOf(w.onWall, ['auto', 'ink', 'paper'], 'auto');
  if (w.kind === 'remote' && !w.url) w.kind = 'preset';
  const k = c.clock;
  k.dateFormat = oneOf(k.dateFormat, ['long', 'short', 'numeric'], 'long');
  k.position = oneOf(k.position, ['above', 'below'], 'above');
  k.font = oneOf(k.font, ['sans', 'serif', 'mono'], 'sans');
  const s = c.search;
  s.opacity = Math.round(num(s.opacity, 40, 100, 100));
  s.width = Math.round(num(s.width, 320, 1200, 640)); s.radius = Math.round(num(s.radius, 0, 28, 16));
  s.openMode = oneOf(s.openMode, PureDeps.OPEN_MODES, 'new');
  s.engineDisplay = oneOf(s.engineDisplay, ['full', 'compact', 'off'], 'full');
  if (s.showEngine === false && s.engineDisplay === 'full') s.engineDisplay = 'off';
  s.showEngine = s.engineDisplay !== 'off';
  s.showGo = s.showGo !== false;
  c.engines = sanitizeEngines(c.engines);
  if (!c.engines.some(e => e.id === c.defaultEngineId && e.enabled)) c.defaultEngineId = (c.engines.find(e => e.enabled) || c.engines[0]).id;
  const sc = c.shortcuts;
  sc.mode = oneOf(sc.mode, ['hidden', 'always'], 'hidden');
  sc.openMode = oneOf(sc.openMode, PureDeps.OPEN_MODES, 'new');
  sc.placement = oneOf(sc.placement, ['auto', 'grid', 'free'], 'auto');
  sc.showGrid = sc.showGrid !== false;
  sc.labelColorMode = oneOf(sc.labelColorMode, ['auto', 'custom'], 'auto');
  sc.labelColor = /^#[0-9a-f]{6}$/i.test(sc.labelColor) ? sc.labelColor.toLowerCase() : '#111316';
  sc.labelBold = sc.labelBold === true;
  sc.labelStroke = oneOf(sc.labelStroke, ['none', 'auto', 'dark', 'light'], 'none');
  sc.labelShadow = sc.labelShadow === true;
  sc.iconSize = Math.round(num(sc.iconSize, 32, 72, 48)); sc.iconRadius = Math.round(num(sc.iconRadius, 0, 24, 14));
  sc.gap = Math.round(num(sc.gap, 8, 32, 16)); sc.cols = Math.round(num(sc.cols, 3, 10, 6));
  sc.iconSource = oneOf(sc.iconSource, ['auto', 'letter', 'site', 'thirdparty'], 'auto');
  sc.thirdPartyFavicon = oneOf(sc.thirdPartyFavicon, ['faviconim', 'iowen', 'google', 'duckduckgo', 'custom'], 'faviconim');
  if (validateFaviconTemplate(sc.customFaviconTemplate)) sc.customFaviconTemplate = '';
  sc.originFetch = sc.originFetch === true;
  sc.brandIcons = sc.brandIcons !== false;
  sc.fallbackStyle = oneOf(sc.fallbackStyle, ['emblem', 'monogram', 'glyph'], 'emblem');
  sc.items = sanitizeItems(sc.items);
  c.layout.preset = oneOf(c.layout.preset, ['minimal', 'time', 'dock', 'custom'], 'minimal');
  for (const key of ['search', 'clock', 'shortcuts']) {
    const p = c.layout[key];
    p.x = num(p.x, 0, 1, 0.5); p.y = num(p.y, 0, 1, 0.5); p.z = Math.round(num(p.z, 0, 5, 0));
  }
  for (const t of PureDeps.TRIGGERS) { const id = c.interactions[t.key]; c.interactions[t.key] = typeof id === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(id) ? id : null; }
  c.extensions = PureDeps.isObj(c.extensions) ? sanitizeJsonData(c.extensions) : {};
  c.hintDismissed = !!c.hintDismissed;
  return c;
}
function validateWallpaperUrl(raw) {
  const error = validateUrl(raw);
  if (error) return error;
  let pathname = new URL(raw).pathname;
  try { pathname = decodeURIComponent(pathname); } catch { /* 非法百分号保持原路径参与检查。 */ }
  return /\.svg$/i.test(pathname) ? '不支持 SVG 壁纸' : null;
}

function isPrivateHost(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, ''); } catch { return true; }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host === '::1' || host === '::') return true;
  if (/^(?:fc|fd)[0-9a-f]{2}:|^fe[89ab][0-9a-f]:/i.test(host)) return true;
  if (host.includes(':')) {
    const mapped = host.match(/^::ffff:([a-f\d]{1,4}):([a-f\d]{1,4})$/i);
    if (mapped) return isPrivateHost('http://' + [parseInt(mapped[1], 16) >> 8, parseInt(mapped[1], 16) & 255, parseInt(mapped[2], 16) >> 8, parseInt(mapped[2], 16) & 255].join('.'));
  }
  const parts = host.split('.').map(Number);
  return parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (parts[0] === 127 || parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
     (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254) || parts.every(n => n === 0));
}

const SECRET_KEY_PATTERN = /(?:^|[._-])(?:token|access[_-]?token|id[_-]?token|refresh[_-]?token|auth|authorization|password|passwd|pwd|secret|api[_-]?key|key|session|sessionid|sid|jwt|bearer|credential|private[_-]?key)(?:$|[._-])/i;
function detectSuspiciousQuery(url) {
  if (validateUrl(url)) return [];
  const names = new Set();
  for (const [key, value] of new URL(url).searchParams) {
    if (SECRET_KEY_PATTERN.test(key) || key.split(/[.\[\]]/).some(part => SECRET_KEY_PATTERN.test(part)) ||
        /(?:^|[\s;&])(?:token|access_token|auth|authorization|password|passwd|pwd|secret|api_key|apikey|session|jwt|bearer|credential|private_key)(?:$|[\s=:])/i.test(value) ||
        /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) names.add(key);
  }
  return [...names];
}

function hasUnsafeKeys(value) {
  const pending = [{ value, depth: 0 }]; let keys = 0;
  while (pending.length) {
    const next = pending.pop();
    if (!next.value || typeof next.value !== 'object') continue;
    if (next.depth > 32) return true;
    for (const key of Object.keys(next.value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) || ++keys > 200000) return true;
      pending.push({ value: next.value[key], depth: next.depth + 1 });
    }
  }
  return false;
}

/* 扩展配置边界：只保留 JSON 数据，限制深度/键数，剔除原型路径。 */
function sanitizeJsonData(value, stripSecrets = false, maxKeys = 10000) {
  let keys = 0;
  const walk = (input, depth) => {
    if (input === null || typeof input === 'boolean' || typeof input === 'string') return input;
    if (typeof input === 'number') return Number.isFinite(input) ? input : null;
    if (depth > 12 || !input || typeof input !== 'object' || (!Array.isArray(input) && ![Object.prototype, null].includes(Object.getPrototypeOf(input)))) return null;
    if (Array.isArray(input)) return input.slice(0, maxKeys).map(item => ++keys <= maxKeys ? walk(item, depth + 1) : null);
    const out = {};
    for (const key of Object.keys(input)) {
      if (++keys > maxKeys) break;
      if (['__proto__', 'constructor', 'prototype'].includes(key) || (stripSecrets && SECRET_KEY_PATTERN.test(key))) continue;
      const item = input[key];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol' || typeof item === 'bigint') continue;
      out[key] = walk(item, depth + 1);
    }
    return out;
  };
  return walk(value, 0);
}

function isKnownAction(id) {
  return PureDeps.ACTIONS.some(action => action.id !== null && action.id === id) || (typeof StartpageCore !== 'undefined' && StartpageCore.hasAction(id));
}
function detectInteractionConflicts(interactions) {
  const unknown = [], duplicates = [], byAction = new Map();
  for (const [key, actionId] of Object.entries(interactions || {})) {
    if (!actionId) continue;
    if (!isKnownAction(actionId)) unknown.push({ key, actionId });
    if (!byAction.has(actionId)) byAction.set(actionId, []);
    byAction.get(actionId).push(key);
  }
  for (const [actionId, keys] of byAction) if (keys.length > 1) duplicates.push({ actionId, keys });
  return { unknown, duplicates };
}

function migrateEnvelope(rawData) {
  if (!PureDeps.isObj(rawData)) return { ok: false, error: '配置必须是对象' };
  if (rawData.schemaVersion > PureDeps.SCHEMA_VERSION) return { ok: false, futureVersion: rawData.schemaVersion };
  if (hasUnsafeKeys(rawData)) return { ok: false, error: '配置包含不允许的字段或过深结构' };
  const config = PureDeps.isObj(rawData.config) ? rawData.config : rawData;
  return { ok: true, config: sanitizeConfig(config), revision: Number.isSafeInteger(rawData.revision) && rawData.revision >= 0 ? rawData.revision : 0 };
}

function hasBlobUrl(value) {
  if (typeof value === 'string') return /^blob:/i.test(value.trim());
  return value !== null && typeof value === 'object' && Object.values(value).some(hasBlobUrl);
}
function buildFullBackup(config, assets) {
  if (hasUnsafeKeys(config)) throw new Error('配置包含不允许的字段');
  if (hasBlobUrl(config)) throw new Error('配置不能包含临时 Blob URL');
  const cleaned = sanitizeJsonData(sanitizeConfig(config), true, 200000);
  return {
    schemaVersion: 1, type: 'startpage-config', exportedAt: new Date().toISOString(),
    includesAssets: !!assets && Object.keys(assets).length > 0,
    note: '不包含密钥、临时 Blob URL 或网络缓存；本地资源仅在 includesAssets 为 true 时随备份提供。',
    config: cleaned, ...(assets ? { assets } : {}),
  };
}
function parseFullBackup(raw) {
  if (typeof raw !== 'string') return { ok: false, error: '备份必须是 JSON 字符串' };
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > 20 * 1024 * 1024) return { ok: false, error: '备份超过 20 MiB 上限' };
  let doc;
  try { doc = JSON.parse(raw); } catch { return { ok: false, error: '不是合法的 JSON 备份' }; }
  if (!PureDeps.isObj(doc) || doc.schemaVersion !== 1 || doc.type !== 'startpage-config' || !PureDeps.isObj(doc.config)) return { ok: false, error: '不支持的备份类型或版本' };
  if (hasUnsafeKeys(doc) || hasBlobUrl(doc.config)) return { ok: false, error: '备份包含不安全字段或临时 Blob URL' };
  if (!doc.assets && bytes > LIMITS.bytes) return { ok: false, error: '不含资源的备份超过 2 MiB 上限' };
  const assets = {};
  if (doc.assets !== undefined) {
    if (!PureDeps.isObj(doc.assets)) return { ok: false, error: '资源必须是对象' };
    let total = 0;
    for (const [id, asset] of Object.entries(doc.assets)) {
      if (!(id === 'wallpaper' || /^icon-[a-zA-Z0-9_-]{4,80}$/.test(id)) || !PureDeps.isObj(asset) ||
          !/^image\/(?:png|jpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon)$/.test(asset.mime) ||
          typeof asset.data !== 'string' || !asset.data.length || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(asset.data)) return { ok: false, error: '资源格式无效：' + id };
      const size = asset.data.length / 4 * 3 - (asset.data.endsWith('==') ? 2 : asset.data.endsWith('=') ? 1 : 0);
      total += size;
      if (size > (id === 'wallpaper' ? 15 : 2) * 1024 * 1024 || total > 15 * 1024 * 1024) return { ok: false, error: '备份资源超过大小上限' };
      assets[id] = { mime: asset.mime, data: asset.data };
    }
  }
  const migrated = migrateEnvelope(doc.config);
  if (!migrated.ok) return { ok: false, error: migrated.futureVersion ? '配置版本高于当前程序，无法导入' : migrated.error };
  const assetCount = Object.keys(assets).length;
  if (!assetCount && bytes > LIMITS.bytes) return { ok: false, error: '不含资源的备份超过 2 MiB 上限' };
  return { ok: true, config: migrated.config, assets, assetCount };
}

if (typeof module !== 'undefined' && module.exports) module.exports = {
  LIMITS, validateUrl, validateWallpaperUrl, isPrivateHost, detectSuspiciousQuery, hostOf, normalizeUrl,
  rootDomainOf, validateFaviconTemplate, buildFaviconTemplateUrl,
  looksLikeDomain, routeInput, buildSearchUrl, templateError, parseImport, planImport, applyPlan, exportShortcuts,
  defaultConfig, mergeConfig, pick, sanitizeItems, sanitizeEngines, sanitizeConfig, sanitizeJsonData,
  hexToRgb, rgbToHex, contrastStrokeForHex, resolveGridPositions, placeItemInGrid, resolveFreePositions, placeItemFree, tidyPositions,
  isKnownAction, detectInteractionConflicts, migrateEnvelope, buildFullBackup, parseFullBackup,
};
/* </pure> */
