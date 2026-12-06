'use strict';
/* 同步执行，避免主题闪烁；存储受限时使用 HTML 自带的默认样式。 */
(() => {
  try {
    const raw = localStorage.getItem('startpage.config.v1') || localStorage.getItem('startpage-demo.config.v1');
    const c = raw ? JSON.parse(raw).config : null;
    if (!c || typeof c !== 'object') return;
    const root = document.documentElement, a = c.appearance || {}, s = c.search || {};
    root.dataset.theme = ['light', 'dark'].includes(a.theme) ? a.theme : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    if (['amber', 'green', 'blue', 'vermilion', 'violet', 'teal', 'slate'].includes(a.accent)) root.dataset.accent = a.accent;
    root.dataset.motion = a.motion === 'reduce' ? 'reduce' : 'system';
    root.dataset.spring = a.springMotion === false ? 'off' : 'on';
    root.dataset.surface = ['glass', 'solid', 'outline'].includes(a.surfaceStyle) ? a.surfaceStyle : 'glass';
    root.lang = ['zh-CN', 'zh-TW', 'en'].includes(a.locale) ? a.locale : 'zh-CN';
    root.style.setProperty('--search-opacity', String(Math.min(100, Math.max(40, Number(s.opacity ?? 100) || 100)) / 100));
  } catch { /* 首屏不能因损坏或不可读的存储中断。 */ }
})();
