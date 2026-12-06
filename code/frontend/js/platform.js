'use strict';
const Platform = (() => {
  const STORAGE_PRIMARY_KEY = 'startpage.config.v1', STORAGE_LEGACY_KEY = 'startpage-demo.config.v1';
  const isExtension = Boolean(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  let writeQueue = Promise.resolve();
  const decode = value => {
    if (typeof value !== 'string') return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    try { return JSON.parse(value); } catch { return null; }
  };
  const newest = values => values.filter(v => v && typeof v === 'object').sort((a, b) => (Number(b.schemaVersion) - Number(a.schemaVersion)) || (Number(b.revision || 0) - Number(a.revision || 0)))[0] || null;
  function readSync() {
    let legacy = null;
    try {
      const primary = decode(localStorage.getItem(STORAGE_PRIMARY_KEY));
      if (primary) return primary;
      legacy = decode(localStorage.getItem(STORAGE_LEGACY_KEY));
      if (legacy) localStorage.setItem(STORAGE_PRIMARY_KEY, JSON.stringify(legacy));
      return legacy;
    } catch { return legacy; }
  }
  async function readAsync() {
    const mirror = readSync();
    if (!isExtension) return mirror;
    try {
      const data = await chrome.storage.local.get([STORAGE_PRIMARY_KEY, STORAGE_LEGACY_KEY]);
      return newest([decode(data[STORAGE_PRIMARY_KEY]), decode(data[STORAGE_LEGACY_KEY]), mirror]);
    } catch { return mirror; }
  }
  function writeSerialized(envelope) {
    let serialized;
    try { serialized = JSON.stringify(envelope); } catch (error) { return Promise.resolve({ ok: false, error: error.message }); }
    let mirrorError = null, previousMirror = null;
    try { previousMirror = localStorage.getItem(STORAGE_PRIMARY_KEY); localStorage.setItem(STORAGE_PRIMARY_KEY, serialized); } catch (error) { mirrorError = error.message; }
    const snapshot = JSON.parse(serialized);
    writeQueue = writeQueue.then(async () => {
      if (isExtension) {
        try { await chrome.storage.local.set({ [STORAGE_PRIMARY_KEY]: snapshot }); return { ok: true }; }
        catch (error) {
          try {
            if (localStorage.getItem(STORAGE_PRIMARY_KEY) === serialized) {
              if (previousMirror === null) localStorage.removeItem(STORAGE_PRIMARY_KEY); else localStorage.setItem(STORAGE_PRIMARY_KEY, previousMirror);
            }
          } catch { /* 保留原始持久化错误。 */ }
          return { ok: false, error: error.message };
        }
      }
      return mirrorError ? { ok: false, error: mirrorError } : { ok: true };
    });
    return writeQueue;
  }
  function onExternalChange(listener) {
    if (isExtension) {
      const handler = (changes, area) => {
        if (area !== 'local') return;
        const changed = changes[STORAGE_PRIMARY_KEY] || changes[STORAGE_LEGACY_KEY];
        if (changed) listener(decode(changed.newValue));
      };
      chrome.storage.onChanged.addListener(handler);
      return () => chrome.storage.onChanged.removeListener(handler);
    }
    const handler = event => {
      if ([STORAGE_PRIMARY_KEY, STORAGE_LEGACY_KEY].includes(event.key)) listener(decode(event.newValue));
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }
  function openUrl(url, mode = 'new') {
    const error = validateUrl(url);
    if (error) return { ok: false, error, degraded: null };
    if (!['current', 'new', 'background'].includes(mode)) return { ok: false, error: '不支持的打开方式', degraded: null };
    if (isExtension) {
      if (mode === 'current') {
        if (chrome.tabs && chrome.tabs.update) chrome.tabs.update({ url }).catch(() => location.assign(url));
        else location.assign(url);
      } else chrome.tabs.create({ url, active: mode !== 'background' });
      return { ok: true, degraded: null };
    }
    if (mode === 'current') { location.assign(url); return { ok: true, degraded: null }; }
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    return { ok: true, degraded: mode === 'background' ? 'background' : (!win ? 'popup' : null) };
  }
  return Object.freeze({
    STORAGE_PRIMARY_KEY, STORAGE_LEGACY_KEY, isExtension, openUrl,
    nativeFaviconUrl: (url, size = 64) => isExtension && !validateUrl(url) ? chrome.runtime.getURL('/_favicon/?pageUrl=' + encodeURIComponent(url) + '&size=' + size) : null,
    async hasOriginFetchPermission() {
      if (!isExtension) return false;
      try { return await chrome.permissions.contains({ origins: ['https://*/*', 'http://*/*'] }); } catch { return false; }
    },
    async requestOriginFetchPermission() {
      if (!isExtension) return false;
      try { return await chrome.permissions.request({ origins: ['https://*/*', 'http://*/*'] }); } catch { return false; }
    },
    async revokeOriginFetchPermission() {
      if (!isExtension) return true;
      try { return await chrome.permissions.remove({ origins: ['https://*/*', 'http://*/*'] }); } catch { return false; }
    },
    async fetchOriginFavicon(url) {
      if (!isExtension) return { ok: false, error: '仅浏览器扩展支持原站图标抓取' };
      const error = validateUrl(url);
      if (error) return { ok: false, error };
      try { return await chrome.runtime.sendMessage({ type: 'mytabs.fetchOriginFavicon', url }); }
      catch (err) { return { ok: false, error: err.message }; }
    },
    openOptions: () => { if (!isExtension) return false; chrome.runtime.openOptionsPage(); return true; },
    storage: Object.freeze({ readSync, readAsync, writeSerialized, onExternalChange }),
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Platform;
