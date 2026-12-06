'use strict';

/* <pure> */
/* ════════════ 0. 工具 ════════════ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const clone = v => JSON.parse(JSON.stringify(v));
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const uid = () => (globalThis.crypto && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
const EASE_OUT = 'cubic-bezier(.215,.61,.355,1)';
const EASE_IN_OUT = 'cubic-bezier(.645,.045,.355,1)';
const SPRING_SMOOTH = 'linear(0, 0.1297 6.3%, 0.3786 12.5%, 0.6197 18.8%, 0.8033 25%, 0.9221 31.3%, 0.9878 37.5%, 1.0173 43.8%, 1.0253 50%, 1.0228 56.3%, 1.0167 62.5%, 1.0104 68.8%, 1.0055 75%, 1.0023 81.3%, 1.0005 87.5%, 0.9996 93.8%, 1)';
const SPRING_TACTILE = 'linear(0, 0.1302 5.6%, 0.3911 11.1%, 0.6524 16.7%, 0.8536 22.2%, 0.9805 27.8%, 1.0438 33.3%, 1.063 38.9%, 1.0573 44.4%, 1.0415 50%, 1.0246 55.6%, 1.0111 61.1%, 1.0023 66.7%, 0.9977 72.2%, 0.9961 77.8%, 0.9962 83.3%, 0.9972 88.9%, 0.9983 94.4%, 1)';
const SUPPORTS_LINEAR_EASING = !!(window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)'));
const SUPPORTS_SIBLING_INDEX = !!(window.CSS && CSS.supports && CSS.supports('animation-delay: calc(sibling-index() * 0.1s)'));
const reduced = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const springEnabled = () => !reduced() && document.documentElement.dataset.spring !== 'off';
const flipEasing = () => (springEnabled() ? (SUPPORTS_LINEAR_EASING ? SPRING_SMOOTH : 'cubic-bezier(.22, 1.12, .36, 1)') : EASE_IN_OUT);
const popEasing = () => (springEnabled() ? (SUPPORTS_LINEAR_EASING ? SPRING_TACTILE : 'cubic-bezier(.34, 1.35, .64, 1)') : EASE_OUT);
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); let t = o; for (const k of ks) t = t[k]; t[last] = v; }

/* DOM 构造器：用户数据一律经 textContent 写入，不拼接 HTML */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'draggable') {
      const on = v === true || v === 'true';
      el.draggable = on;
      el.setAttribute('draggable', on ? 'true' : 'false');
      continue;
    }
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') { for (const p in v) { if (p.startsWith('--')) el.style.setProperty(p, String(v[p])); else el.style[p] = v[p]; } }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el) { try { el[k] = v; } catch (e) { el.setAttribute(k, v === true ? '' : v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === '') continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

/* 图标：自绘 SVG，统一 24 网格、1.75 描边、圆头圆角 */
const ICONS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  'arrow-right': '<path d="M4 12h15"/><path d="M13 6l6 6-6 6"/>',
  'arrow-left': '<path d="M20 12H5"/><path d="M11 6l-6 6 6 6"/>',
  'arrow-up-right': '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
  'arrow-bend': '<path d="M5 19v-6a4 4 0 0 1 4-4h10"/><path d="M15 5l4 4-4 4"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  layout: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 10v9"/>',
  pointer: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3.5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.8-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10" r="1"/>',
  database: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/>',
  more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
  undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.4a2.6 2.6 0 0 1 5 1c0 1.7-2.5 2.1-2.5 3.6"/><circle cx="12" cy="17.2" r=".7"/>',
  align: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  alert: '<path d="M12 4L3.5 19h17L12 4z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6"/>',
  upload: '<path d="M12 16V5"/><path d="M7 10l5-5 5 5"/><path d="M5 19h14"/>',
  download: '<path d="M12 5v11"/><path d="M7 11l5 5 5-5"/><path d="M5 19h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="8" r=".6"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
  sparkles: '<path d="M12 3.5c.8 4.4 4.1 7.7 8.5 8.5-4.4.8-7.7 4.1-8.5 8.5-.8-4.4-4.1-7.7-8.5-8.5 4.4-.8 7.7-4.1 8.5-8.5z"/>',
  code: '<path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 6.5l-3 11"/>',
  branch: '<circle cx="7" cy="6.5" r="2.2"/><circle cx="7" cy="17.5" r="2.2"/><circle cx="17" cy="9.5" r="2.2"/><path d="M7 8.7v6.6M17 11.7c0 3-2.5 5.8-7.8 5.8"/>',
  terminal: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7.5 10l3 2.5-3 2.5M12.5 15h4"/>',
  compass: '<circle cx="12" cy="12" r="8"/><path d="M15.5 8.5l-2.1 5-5 2.1 2.1-5 5-2.1z"/>',
  play: '<path d="M8.5 6.8l9 5.2-9 5.2V6.8z"/>',
  music: '<path d="M5 13v-2M8.5 15.5v-7M12 18v-12M15.5 15.5v-7M19 13v-2"/>',
  bookmark: '<path d="M6.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v13.5l-7-3.6-7 3.6V6a1.5 1.5 0 0 1 1.5-1.5z"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4.5 7l7.5 5.5L19.5 7"/>',
  pen: '<path d="M12 19.5l7.5-7.5-4.5-4.5-7.5 7.5-1.5 6 6-1.5z"/><path d="M13.5 9l4.5 4.5"/>',
  bag: '<path d="M6 8.5h12l-1 10.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19L6 8.5z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  'geo-diamond': '<path d="M12 4.5L19.5 12 12 19.5 4.5 12z"/><circle cx="12" cy="12" r="2.2"/>',
  'geo-rings': '<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="2.8"/>',
  'geo-arch': '<path d="M6.5 18v-5.5a5.5 5.5 0 0 1 11 0V18"/><path d="M5 18h14"/>',
  'geo-hex': '<path d="M12 4.5l6.5 3.75v7.5L12 19.5l-6.5-3.75v-7.5z"/><circle cx="12" cy="12" r="1.8"/>',
  'geo-wave': '<circle cx="7.5" cy="16.5" r="1.5"/><path d="M7.5 11.5a5 5 0 0 1 5 5M7.5 6.8a9.7 9.7 0 0 1 9.7 9.7"/>',
  'geo-nodes': '<circle cx="7.5" cy="7.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/><circle cx="16.5" cy="7.5" r="2"/><path d="M9.5 7.5h5M16.5 9.5v5"/>',
};
const GEO_MARKS = ['geo-diamond', 'geo-rings', 'geo-arch', 'geo-hex', 'geo-wave', 'geo-nodes'];
const MOTIF_SVGS = [
  '<circle cx="42" cy="42" r="26" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="42" cy="42" r="16" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  '<path d="M-4 36L36 -4M8 48L48 8M24 52L52 24" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  '<circle cx="10" cy="10" r="1.6" fill="currentColor"/><circle cx="24" cy="10" r="1.6" fill="currentColor"/><circle cx="38" cy="10" r="1.6" fill="currentColor"/><circle cx="10" cy="38" r="1.6" fill="currentColor"/><circle cx="38" cy="38" r="1.6" fill="currentColor"/>',
  '<path d="M0 36Q24 18 48 36M0 44Q24 26 48 44" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  '<rect x="6" y="6" width="36" height="36" rx="8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 4"/>',
  '<path d="M24 2v44M2 24h44" fill="none" stroke="currentColor" stroke-width="1" opacity=".65"/>',
];
function hashOf(str) { let n = 2166136261; const s = String(str || ''); for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); return n >>> 0; }
function semanticMark(host, title) {
  const sig = (String(host || '') + ' ' + String(title || '')).toLowerCase();
  if (/(github|gitlab|bitbucket|gitee)/.test(sig)) return 'branch';
  if (/(developer\.mozilla|mdn|docs\.|devdocs)/.test(sig)) return 'compass';
  if (/(stackoverflow|v2ex|ycombinator|terminal|shell|linux|rust|python)/.test(sig)) return 'terminal';
  if (/(juejin|cnblogs|npmjs|codepen|掘金|开发|代码|编程)/.test(sig)) return 'code';
  if (/(chatgpt|openai|deepseek|claude|anthropic|kimi|moonshot|gemini|perplexity|hugging|poe|\bai\b)/.test(sig)) return 'sparkles';
  if (/(bilibili|youtube|youtu\.be|vimeo|twitch|netflix|iqiyi|youku|movie|电影|视频|哔哩)/.test(sig)) return 'play';
  if (/(music|spotify|soundcloud|bandcamp|网易云|音乐)/.test(sig)) return 'music';
  if (/(zhihu|douban|weread|wiki|medium|substack|notion|知乎|豆瓣|读书|阅读|文档|博客)/.test(sig)) return 'bookmark';
  if (/(mail|gmail|outlook|proton|邮箱)/.test(sig)) return 'mail';
  if (/(figma|dribbble|behance|unsplash|canva|design|设计)/.test(sig)) return 'pen';
  if (/(amazon|taobao|tmall|\bjd\.|shop|store|购物)/.test(sig)) return 'bag';
  return GEO_MARKS[hashOf(host) % GEO_MARKS.length];
}
function shortCodeOf(title, host) {
  const t = String(title || '').trim();
  if (t) {
    const cjk = t.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
    if (cjk && cjk.length >= 2) return cjk.slice(0, 2).join('');
    if (cjk && cjk.length === 1) return cjk[0];
    const words = t.split(/[\s\-_./]+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    const caps = t.match(/[A-Z]/g);
    if (caps && caps.length >= 2 && caps.length <= 3 && t.length <= 12) return caps.slice(0, 3).join('');
    if (t.length <= 3) return t.toUpperCase();
    return t.slice(0, 2).toUpperCase();
  }
  const h0 = String(host || '').replace(/^www\./, '').split('.')[0] || '?';
  return h0.slice(0, 2).toUpperCase();
}
function motifBackdrop(host) {
  const s = document.createElement('span');
  s.className = 'avatar__motif';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg viewBox="0 0 48 48" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" focusable="false">' + MOTIF_SVGS[hashOf(host + ':m') % MOTIF_SVGS.length] + '</svg>';
  return s;
}

/* 搜索引擎专属矢量徽标：直接绘制干净图形，不使用灰底文字方块 */
const ENGINE_BRAND_SVGS = {
  bing: '<path d="M6.4 3.2l3.7 1.35v11.1l5.15-2.95-2.55-1.2-1.55-3.85 7.95 2.8v4.05l-8.95 5.2-3.75-2.05V3.2z" fill="var(--brand-bing,#008373)"/>',
  google: '<path d="M21.6 12.23c0-.72-.06-1.4-.18-2.05H12v3.88h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.98-4.3 2.98-7.35z" fill="#4285F4"/><path d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.23-2.5c-.9.6-2.04.96-3.39.96-2.6 0-4.81-1.76-5.6-4.12H3.07v2.58A10 10 0 0 0 12 22z" fill="#34A853"/><path d="M6.4 13.92a6.03 6.03 0 0 1 0-3.84V7.5H3.07a10 10 0 0 0 0 9l3.33-2.58z" fill="#FBBC05"/><path d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.96 14.7 2 12 2a10 10 0 0 0-8.93 5.5l3.33 2.58C7.19 7.72 9.4 5.96 12 5.96z" fill="#EA4335"/>',
  baidu: '<g fill="var(--brand-baidu,#2952e8)"><ellipse cx="9.2" cy="6.6" rx="1.75" ry="2.45" transform="rotate(-10 9.2 6.6)"/><ellipse cx="14.8" cy="6.6" rx="1.75" ry="2.45" transform="rotate(10 14.8 6.6)"/><ellipse cx="5.4" cy="10.7" rx="1.65" ry="2.25" transform="rotate(-24 5.4 10.7)"/><ellipse cx="18.6" cy="10.7" rx="1.65" ry="2.25" transform="rotate(24 18.6 10.7)"/><path d="M12 10.6c-2.75 0-5.4 2.15-5.4 4.85 0 2.1 1.65 3.55 3.7 3.55.72 0 1.24-.22 1.7-.22s.98.22 1.7.22c2.05 0 3.7-1.45 3.7-3.55 0-2.7-2.65-4.85-5.4-4.85z"/></g>',
  github: '<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.25a9.75 9.75 0 0 0-3.08 19c.49.09.67-.21.67-.47v-1.66c-2.72.59-3.29-1.31-3.29-1.31-.44-1.13-1.08-1.43-1.08-1.43-.89-.6.07-.59.07-.59.98.07 1.49 1.01 1.49 1.01.87 1.49 2.28 1.06 2.84.81.09-.63.34-1.06.62-1.31-2.17-.25-4.45-1.09-4.45-4.83 0-1.07.38-1.94 1.01-2.62-.1-.25-.44-1.24.1-2.59 0 0 .82-.26 2.68 1a9.35 9.35 0 0 1 4.88 0c1.86-1.26 2.68-1 2.68-1 .54 1.35.2 2.34.1 2.59.63.68 1.01 1.55 1.01 2.62 0 3.75-2.29 4.58-4.47 4.82.35.3.66.9.66 1.81v2.69c0 .26.18.57.68.47A9.75 9.75 0 0 0 12 2.25z" fill="currentColor"/>',
  bilibili: '<g fill="none" stroke="var(--brand-bili,#00a1d6)" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4.2l2.5 2.5M15.5 4.2L13 6.7"/><rect x="3.5" y="7" width="17" height="12.2" rx="3.4"/><path d="M9 11.6v2.2M15 11.6v2.2"/></g>',
};
function engineBrandKey(engine) {
  if (!engine) return '';
  const id = String(engine.id || '').toLowerCase();
  if (ENGINE_BRAND_SVGS[id]) return id;
  const sig = (String(engine.name || '') + ' ' + String(engine.searchUrl || '')).toLowerCase();
  if (/bing\.com|必应/.test(sig)) return 'bing';
  if (/google\.|谷歌/.test(sig)) return 'google';
  if (/baidu\.com|百度/.test(sig)) return 'baidu';
  if (/github\.com/.test(sig)) return 'github';
  if (/bilibili\.com|b站|哔哩/.test(sig)) return 'bilibili';
  return '';
}
function engineMark(engine, size = 18) {
  const s = document.createElement('span');
  s.className = 'engine-mark';
  s.setAttribute('aria-hidden', 'true');
  const key = engineBrandKey(engine);
  if (key) {
    s.dataset.brand = key;
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" focusable="false">' + ENGINE_BRAND_SVGS[key] + '</svg>';
    return s;
  }
  const url = engine && engine.searchUrl ? engine.searchUrl.replace('{query}', 'q') : '';
  const host = url ? hostOf(url) : (engine ? engine.name : '');
  const mk = semanticMark(host, engine ? engine.name : '');
  s.dataset.brand = 'custom';
  s.style.setProperty('--eh', String(hueOf(host)));
  s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + (ICONS[mk] || ICONS.search) + '</svg>';
  return s;
}

/* 内置高频网站高清矢量图标（按主域匹配，0ms 离线秒开，涵盖 DeepSeek 开放平台等常见子域） */
const SITE_BRANDS = {
  'deepseek.com': { bg: '#4d6bfe', fg: '#ffffff', svg: '<path d="M5.2 13.6c1.2-4.2 5.4-6.9 9.5-5.8 1.5.4 2.7 1.2 3.5 2.3.5.7 1.4.4 1.6-.4-.1 2.2-.9 4.5-2.6 6.1-2.5 2.4-6.4 3.1-9.6 1.7-1.6-.7-2.8-2.1-2.4-3.9zm5.3-.8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z" fill="currentColor"/>' },
  'openai.com': { bg: '#10a37f', fg: '#ffffff', svg: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="12" r="2.7"/><path d="M12 4.5a3.5 3.5 0 0 1 3.5 3.5v4M18.5 8.2a3.5 3.5 0 0 1-1.3 4.8l-3.5 2M18.5 15.8a3.5 3.5 0 0 1-4.8 1.3l-3.5-2M12 19.5a3.5 3.5 0 0 1-3.5-3.5v-4M5.5 15.8a3.5 3.5 0 0 1 1.3-4.8l3.5-2M5.5 8.2a3.5 3.5 0 0 1 4.8-1.3l3.5 2"/></g>' },
  'chatgpt.com': { alias: 'openai.com' },
  'claude.ai': { bg: '#d97757', fg: '#ffffff', svg: '<path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3L6.3 17.7" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' },
  'anthropic.com': { alias: 'claude.ai' },
  'moonshot.cn': { bg: '#18191c', fg: '#ffffff', svg: '<path d="M15.8 5.2a7 7 0 1 0 3 12.9A6 6 0 0 1 15.8 5.2z" fill="currentColor"/><circle cx="17.2" cy="7.4" r="1.4" fill="#60a5fa"/>' },
  'github.com': { bg: '#161b22', fg: '#ffffff', svg: ENGINE_BRAND_SVGS.github },
  'gitee.com': { bg: '#c71d23', fg: '#ffffff', svg: '<path d="M12 4.5a7.5 7.5 0 1 0 7.5 7.5h-6.8a1.2 1.2 0 0 0-1.2 1.2v1.1a1.2 1.2 0 0 0 1.2 1.2h3.4a3.8 3.8 0 1 1-3.8-6.4h5.6A7.5 7.5 0 0 0 12 4.5z" fill="currentColor"/>' },
  'bilibili.com': { bg: '#00a1d6', fg: '#ffffff', svg: '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 4.5l2.5 2.5M15.5 4.5L13 7"/><rect x="3.8" y="7.2" width="16.4" height="11.6" rx="3.2"/><path d="M9.2 11.8v2.2M14.8 11.8v2.2"/></g>' },
  'zhihu.com': { bg: '#0066ff', fg: '#ffffff', svg: '<text x="12" y="16.2" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="800" fill="currentColor">知</text>' },
  'juejin.cn': { bg: '#1e80ff', fg: '#ffffff', svg: '<path d="M12 5.4l3 2.4-3 2.4-3-2.4zm0 5.4l5.6 4.4-5.6 4.4-5.6-4.4 1.6-1.3 4 3.2 4-3.2z" fill="currentColor"/>' },
  'douban.com': { bg: '#00b51d', fg: '#ffffff', svg: '<text x="12" y="16.2" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="800" fill="currentColor">豆</text>' },
  'weread.qq.com': { bg: '#1b88ee', fg: '#ffffff', svg: '<path d="M5 6.5h6a2 2 0 0 1 2 2V18a2 2 0 0 0-2-2H5V6.5zm14 0h-6a2 2 0 0 0-2 2V18a2 2 0 0 1 2-2h6V6.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' },
  'xiaohongshu.com': { bg: '#ff2442', fg: '#ffffff', svg: '<text x="12" y="16" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="800" fill="currentColor">红</text>' },
  'weibo.com': { bg: '#e6162d', fg: '#ffffff', svg: '<path d="M10.5 17.8c-3.5 0-6.2-1.8-6.2-4.2 0-1.6 1.1-3.4 3-4.8 2-1.5 4.2-1.9 4.8-1 .3.4.1 1.1-.1 1.6 1.7-.7 3.7-.4 4.2.7.4.8 0 1.7-.5 2.4 1.2.4 1.8 1.2 1.6 2.2-.3 1.8-3.1 3.1-6.8 3.1z" fill="currentColor"/><path d="M15.6 6.2a4.8 4.8 0 0 1 3.8 4.4M15.4 8.6a2.4 2.4 0 0 1 1.8 2.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' },
  'taobao.com': { bg: '#ff5000', fg: '#ffffff', svg: '<text x="12" y="16.2" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="800" fill="currentColor">淘</text>' },
  'jd.com': { bg: '#e1251b', fg: '#ffffff', svg: '<text x="12" y="15.8" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="800" fill="currentColor">JD</text>' },
  'aliyun.com': { bg: '#ff6a00', fg: '#ffffff', svg: '<path d="M7.5 8.5L4.5 12l3 3.5M16.5 8.5l3 3.5-3 3.5M9.5 12h5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' },
  'tencent.com': { bg: '#0052d9', fg: '#ffffff', svg: '<path d="M6.5 16.5h10.8a3.2 3.2 0 0 0 .5-6.4A4.8 4.8 0 0 0 8.5 8.6a3.6 3.6 0 0 0-2 7.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' },
  'feishu.cn': { bg: '#3370ff', fg: '#ffffff', svg: '<path d="M5.5 7.2l13 4.8-5.4 2.3-2.5 4.7-1.6-6.2z" fill="currentColor"/>' },
  'csdn.net': { bg: '#fc5531', fg: '#ffffff', svg: '<path d="M16.5 8.5A5.5 5.5 0 1 0 16.5 15.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' },
  'youtube.com': { bg: '#ff0000', fg: '#ffffff', svg: '<path d="M10 8.5l6.5 3.5-6.5 3.5z" fill="currentColor"/>' },
  'notion.so': { bg: '#18181b', fg: '#ffffff', svg: '<path d="M7.5 17V7.2l7.5 9.6V7.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  'figma.com': { bg: '#1e1e1e', fg: '#ffffff', svg: '<circle cx="9.5" cy="7.5" r="2.5" fill="#f24e1e"/><circle cx="14.5" cy="7.5" r="2.5" fill="#ff7262"/><circle cx="9.5" cy="12" r="2.5" fill="#a259ff"/><circle cx="14.5" cy="12" r="2.5" fill="#1abcfe"/><circle cx="9.5" cy="16.5" r="2.5" fill="#0acf83"/>' },
  'mozilla.org': { bg: '#1b1b1b', fg: '#ffffff', svg: '<path d="M5.5 16.5V8l3.5 5.5L12.5 8v8.5M15.5 16.5h3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
  'stackoverflow.com': { bg: '#f48024', fg: '#ffffff', svg: '<path d="M6.5 14v4h11v-4M8.5 15.5h7M9 12.8l6.8 1.4M10.2 9.8l6.2 2.8M12.2 7l5.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' },
  'music.163.com': { bg: '#d43c33', fg: '#ffffff', svg: '<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12.5 7.5v5.8a1.8 1.8 0 1 1-1.5-1.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' },
  'google.com': { bg: '#ffffff', fg: '#4285f4', svg: ENGINE_BRAND_SVGS.google },
  'baidu.com': { bg: '#2952e8', fg: '#ffffff', svg: '<g fill="currentColor"><ellipse cx="9.2" cy="6.6" rx="1.75" ry="2.45" transform="rotate(-10 9.2 6.6)"/><ellipse cx="14.8" cy="6.6" rx="1.75" ry="2.45" transform="rotate(10 14.8 6.6)"/><ellipse cx="5.4" cy="10.7" rx="1.65" ry="2.25" transform="rotate(-24 5.4 10.7)"/><ellipse cx="18.6" cy="10.7" rx="1.65" ry="2.25" transform="rotate(24 18.6 10.7)"/><path d="M12 10.6c-2.75 0-5.4 2.15-5.4 4.85 0 2.1 1.65 3.55 3.7 3.55.72 0 1.24-.22 1.7-.22s.98.22 1.7.22c2.05 0 3.7-1.45 3.7-3.55 0-2.7-2.65-4.85-5.4-4.85z"/></g>' },
  'bing.com': { bg: '#008373', fg: '#ffffff', svg: '<path d="M6.4 3.2l3.7 1.35v11.1l5.15-2.95-2.55-1.2-1.55-3.85 7.95 2.8v4.05l-8.95 5.2-3.75-2.05V3.2z" fill="currentColor"/>' },
  'v2ex.com': { bg: '#202124', fg: '#ffffff', svg: '<path d="M6.5 7.5L12 17l5.5-9.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' },
};
function siteBrandSpec(urlOrHost) {
  const host = String(urlOrHost || '').toLowerCase().replace(/^www\./, '');
  let spec = SITE_BRANDS[host];
  if (!spec && typeof rootDomainOf === 'function') {
    spec = SITE_BRANDS[rootDomainOf(host)];
  }
  if (spec && spec.alias) spec = SITE_BRANDS[spec.alias];
  return spec || null;
}
function icon(name, size = 18) {
  const s = document.createElement('span');
  s.className = 'icon';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + (ICONS[name] || '') + '</svg>';
  return s;
}
let announceTimer = 0;
function announce(msg) {
  const el = $('#status'); if (!el) return;
  el.textContent = ''; clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { el.textContent = msg; }, 40);
}
const letterOf = title => { const t = String(title || '').trim(); if (!t) return '?'; const ch = [...t][0]; return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch; };
const hueOf = url => (hashOf(url) % 24) * 15;
