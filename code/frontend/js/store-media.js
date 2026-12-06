'use strict';

/* ════════════ 5. 状态存储（localStorage，无后端） ════════════ */
let futureSchemaVersion = null;
function loadState() {
  const raw = Platform.storage.readSync();
  const migrated = raw ? migrateEnvelope(raw) : null;
  if (migrated && migrated.ok) return { config: migrated.config, revision: migrated.revision };
  if (migrated && migrated.futureVersion) futureSchemaVersion = migrated.futureVersion;
  return { config: defaultConfig(), revision: 0 };
}
let state = loadState();
const cfg = () => state.config;
const envelope = () => ({ schemaVersion: SCHEMA_VERSION, revision: state.revision, config: state.config });
function persist() {
  if (futureSchemaVersion) return Promise.resolve({ ok: false, error: '配置来自更高版本，已停止写入以保护数据。' });
  return Platform.storage.writeSerialized(envelope());
}
function paintState() { render(); syncControls(document.documentElement); }
function commit(mutator) {
  if (futureSchemaVersion) { notify('配置来自更高版本，请更新程序后再保存。', 'error'); return false; }
  const stored = Platform.storage.readSync();
  if (stored && stored.schemaVersion > SCHEMA_VERSION) { futureSchemaVersion = stored.schemaVersion; return false; }
  if (stored && stored.revision > state.revision) {
    const next = migrateEnvelope(stored); if (next.ok) state = { config: next.config, revision: next.revision };
  }
  mutator(state.config); state.revision++;
  persist().then(result => { if (!result.ok) notify('保存失败：' + (result.error || '浏览器本地存储不可用或已满。'), 'error'); });
  paintState();
  return true;
}
let checkedCommitQueue = Promise.resolve();
function commitWithRevision(expectedRevision, mutator) {
  const execute = async () => {
    const raw = await Platform.storage.readAsync();
    const migrated = raw ? migrateEnvelope(raw) : null;
    if (migrated && migrated.futureVersion) { futureSchemaVersion = migrated.futureVersion; return { ok: false, conflict: true }; }
    if (futureSchemaVersion || expectedRevision !== state.revision || (migrated && migrated.ok && migrated.revision > expectedRevision)) return { ok: false, conflict: true };
    const previous = state, draft = clone(state.config);
    mutator(draft);
    state = { config: sanitizeConfig(draft), revision: expectedRevision + 1 };
    const result = await persist();
    if (!result.ok) { if (state.revision === expectedRevision + 1) state = previous; return { ok: false, error: result.error }; }
    paintState(); return { ok: true };
  };
  const run = () => globalThis.navigator && navigator.locks ? navigator.locks.request('startpage-config', execute) : execute();
  const pending = checkedCommitQueue.then(run);
  checkedCommitQueue = pending.catch(() => {});
  return pending;
}
let storageUnsubscribe = null;
async function hydrateStorage() {
  if (!storageUnsubscribe) storageUnsubscribe = Platform.storage.onExternalChange(acceptExternalState);
  acceptExternalState(await Platform.storage.readAsync());
  if (futureSchemaVersion) notify('检测到更高版本配置：当前页面只读，请更新程序。', 'error');
}
function acceptExternalState(raw) {
  if (!raw) return;
  const next = migrateEnvelope(raw);
  if (!next.ok) { if (next.futureVersion) futureSchemaVersion = next.futureVersion; return; }
  if (next.revision <= state.revision) return;
  state = { config: next.config, revision: next.revision };
  paintState();
  if (typeof renderEngineList === 'function') renderEngineList();
  if (cfg().wallpaper.kind === 'local') loadLocalWall();
}
/* ════════════ 6. 顶层面板的关闭（兼容不支持 overlay / 离散 display 过渡的浏览器） ════════════ */
let canDisplay;
function canTransitionDisplay() {
  if (canDisplay !== undefined) return canDisplay;
  if (!window.CSS || !CSS.supports || !CSS.supports('transition-behavior', 'allow-discrete') || !document.body) return (canDisplay = false);
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  canDisplay = getComputedStyle(probe).display === 'block';
  probe.remove();
  return canDisplay;
}
const supportsTopLayerExit = () => !!(window.CSS && CSS.supports && CSS.supports('overlay', 'auto')) && canTransitionDisplay();
async function closeTopLayer(el) {
  if (!supportsTopLayerExit()) {
    el.setAttribute('data-closing', '');
    const anims = el.getAnimations({ subtree: true });
    if (anims.length) await Promise.race([Promise.allSettled(anims.map(a => a.finished)), new Promise(r => setTimeout(r, 2000))]);
    if (!el.hasAttribute('data-closing')) return;
    el.removeAttribute('data-closing');
  }
  if (el.hasAttribute('popover')) el.hidePopover(); else el.close();
}

/* ════════════ 7. 主题与壁纸 ════════════ */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const resolvedTheme = () => { const p = cfg().appearance.theme; return p === 'system' ? (darkMQ.matches ? 'dark' : 'light') : p; };
function applyTheme() {
  const root = document.documentElement, theme = resolvedTheme(), a = cfg().appearance;
  root.lang = a.locale || 'zh-CN';
  root.style.setProperty('--search-opacity', String((cfg().search.opacity ?? 100) / 100));
  root.dataset.theme = theme;
  root.dataset.accent = a.accent;
  root.dataset.motion = a.motion;
  root.dataset.spring = a.springMotion === false ? 'off' : 'on';
  root.dataset.surface = a.surfaceStyle || 'glass';
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#0d1216' : '#e8ecef';
}

let lastValidWall = null;
let wallObjectUrl = null, wallLum = null, wallSrc = '', wallToken = 0, lastPreset = 'day', wallImg = null;
/* 图片壁纸的 <img> 在真正用到时才创建：默认（纯色/渐变）不产生任何图片节点 */
function wallImage() {
  if (!wallImg) { wallImg = h('img', { class: 'wall__img', alt: '', decoding: 'async' }); wallImg.hidden = true; $('#wall').prepend(wallImg); }
  return wallImg;
}
function applyWallpaper() {
  const w = cfg().wallpaper, wall = $('#wall'), mask = $('#wall-mask');
  if (!wall || !mask) return;
  wall.dataset.kind = w.kind;
  wall.className = 'wall wp wp-' + (w.kind === 'preset' ? w.preset : lastPreset);
  wall.style.removeProperty('--wall-base');
  if (w.kind === 'solid') wall.style.setProperty('--wall-base', w.color);
  else if (w.kind === 'gradient') wall.style.setProperty('--wall-base', 'linear-gradient(' + w.angle + 'deg, ' + w.color + ', ' + w.color2 + ')');
  if (w.kind === 'local' || w.kind === 'remote') {
    let img = wallImage();
    const src = w.kind === 'local' ? wallObjectUrl : w.url;
    if (src && src !== wallSrc) {
      const token = ++wallToken; wallSrc = src;
      /* 新图在独立节点解码成功后才替换，失败/离线期间保留上张图片。 */
      img = h('img', { class: 'wall__img', alt: '', decoding: 'async' });
      img.onload = () => {
        if (token !== wallToken) return;
        wallImg.replaceWith(img); wallImg = img; img.hidden = false;
        lastValidWall = { src, wallpaper: clone(w), image: img }; sampleWall();
        if (w.kind === 'remote') cacheRemoteImage('wall:' + w.url, w.url, 20 * 1024 * 1024);
      };
      img.onerror = () => { if (token !== wallToken) return; wallFailed(w.url, token); };
      img.src = src;
    } else if (!src && !wallSrc) { img.hidden = true; } /* 尚无图片源时继续显示上一张已加载的图片 */
    img.style.objectFit = w.fit;
    img.style.objectPosition = w.position || 'center';
    img.style.filter = 'blur(' + w.blur + 'px) brightness(' + (w.brightness / 100) + ')';
    mask.style.opacity = String(w.mask);
  } else {
    wallToken++;
    if (wallImg) wallImg.hidden = true;
    wallSrc = ''; wallLum = null;
    lastPreset = w.preset;
  }
  applyWallInk();
}
/* 加载失败或离线时回退到上一次可用的预设背景，不阻塞搜索框 */
async function wallFailed(url, token) {
  const cached = await idbRun('readonly', store => store.get('wall:' + url), 'cache');
  if (token !== wallToken) return;
  let img = wallImage();
  if (cached.ok && cached.value && cached.value.blob instanceof Blob) {
    if (cachedWallUrl) URL.revokeObjectURL(cachedWallUrl);
    cachedWallUrl = URL.createObjectURL(cached.value.blob);
    wallSrc = cachedWallUrl;
    const cachedImg = h('img', { class: 'wall__img', alt: '', decoding: 'async' }), w = cfg().wallpaper;
    cachedImg.style.objectFit = w.fit; cachedImg.style.objectPosition = w.position || 'center';
    cachedImg.style.filter = 'blur(' + w.blur + 'px) brightness(' + (w.brightness / 100) + ')';
    cachedImg.onload = () => {
      if (token !== wallToken) return;
      wallImg.replaceWith(cachedImg); wallImg = cachedImg; cachedImg.hidden = false;
      lastValidWall = { src: cachedWallUrl, wallpaper: clone(w), image: cachedImg }; sampleWall();
    };
    cachedImg.onerror = () => { if (token === wallToken) wallSrc = ''; };
    cachedImg.src = cachedWallUrl; return;
  }
  if (lastValidWall) {
    if (img !== lastValidWall.image) { img.replaceWith(lastValidWall.image); wallImg = lastValidWall.image; img = wallImg; }
    wallSrc = lastValidWall.src; img.hidden = false;
    img.style.objectFit = lastValidWall.wallpaper.fit;
    img.style.objectPosition = lastValidWall.wallpaper.position || 'center';
    img.style.filter = 'blur(' + lastValidWall.wallpaper.blur + 'px) brightness(' + (lastValidWall.wallpaper.brightness / 100) + ')';
    $('#wall-mask').style.opacity = String(lastValidWall.wallpaper.mask);
  } else { img.hidden = true; wallSrc = ''; }
  /* 保留用户配置，恢复网络后仍能重试；预设底层始终可见。 */
}
let cachedWallUrl = null;
/* 自动判断图片明暗，决定时钟文字用深色还是浅色；跨域图片无法取样时按主题处理 */
function sampleWall() {
  const img = wallImage(); wallLum = null;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    wallLum = sum / (d.length / 4) / 255;
  } catch (e) { wallLum = null; }
  applyWallInk();
}
function applyWallInk() {
  const w = cfg().wallpaper, root = document.documentElement, mask = $('#wall-mask');
  if (!mask) return;
  let ink = '';
  if (w.kind === 'local' || w.kind === 'remote') {
    if (w.onWall === 'ink') ink = 'ink';
    else if (w.onWall === 'paper') ink = 'paper';
    else ink = wallLum == null ? (root.dataset.theme === 'dark' ? 'paper' : 'ink') : (wallLum > 0.55 ? 'ink' : 'paper');
  }
  root.dataset.wallInk = ink;
  mask.style.background = ink === 'paper' ? '#000' : '#fff';
}

/* 本地壁纸：Blob 存 IndexedDB，重启后仍可用；失败时退化为仅本次会话有效 */
function idbOpen() {
  return new Promise((res, rej) => {
    const request = indexedDB.open('startpage-assets', 2);
    request.onupgradeneeded = () => {
      for (const name of ['assets', 'cache']) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onsuccess = () => res(request.result);
    request.onerror = () => rej(request.error);
  });
}
async function idbRun(mode, fn, storeName = 'assets') {
  try {
    const db = await idbOpen();
    return await new Promise(resolve => {
      const tx = db.transaction(storeName, mode), request = fn(tx.objectStore(storeName));
      tx.oncomplete = () => { db.close(); resolve({ ok: true, value: request ? request.result : undefined }); };
      tx.onerror = tx.onabort = () => { db.close(); resolve({ ok: false }); };
    });
  } catch { return { ok: false }; }
}
let checkedLegacyWallpaper = false;
async function legacyWallpaper() {
  if (checkedLegacyWallpaper) return null;
  checkedLegacyWallpaper = true;
  if (!globalThis.indexedDB) return null;
  return new Promise(resolve => {
    const request = indexedDB.open('startpage-demo-assets');
    let created = false;
    request.onupgradeneeded = () => { created = true; request.transaction.abort(); };
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      if (created || !db.objectStoreNames.contains('assets')) { db.close(); resolve(null); return; }
      const tx = db.transaction('assets', 'readonly'), get = tx.objectStore('assets').get('wallpaper');
      tx.oncomplete = () => { db.close(); resolve(get.result instanceof Blob ? get.result : null); };
      tx.onerror = tx.onabort = () => { db.close(); resolve(null); };
    };
  });
}
async function setLocalWallpaper(file) {
  if (file.size > 20 * 1024 * 1024) return '图片超过 20 MiB 上限';
  if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(file.type)) return '仅支持 PNG、JPEG、WebP、GIF、AVIF、BMP 图片';
  try { const bmp = await createImageBitmap(file); bmp.close(); } catch (e) { return '无法解码该图片'; }
  const saved = await idbRun('readwrite', st => st.put(file, 'wallpaper'));
  if (wallObjectUrl) URL.revokeObjectURL(wallObjectUrl);
  wallObjectUrl = URL.createObjectURL(file);
  commit(c => { c.wallpaper.kind = 'local'; });
  return saved.ok ? null : '图片已应用，但当前环境无法持久保存，重启浏览器后需要重新选择';
}
async function loadLocalWall() {
  const result = await idbRun('readonly', store => store.get('wallpaper'));
  let blob = result.ok && result.value instanceof Blob ? result.value : await legacyWallpaper();
  if (blob) {
    if (!result.value) await idbRun('readwrite', store => store.put(blob, 'wallpaper'));
    if (wallObjectUrl) URL.revokeObjectURL(wallObjectUrl);
    wallObjectUrl = URL.createObjectURL(blob); applyWallpaper(); return;
  }
  if (cfg().wallpaper.kind === 'local') commit(c => { c.wallpaper.kind = 'preset'; });
  const status = $('#wall-status'); if (status) setStatus(status, '未找到本地壁纸图片，已恢复预设背景。', 'error');
}
async function clearLocalWallpaper() {
  const result = await idbRun('readwrite', store => store.delete('wallpaper'));
  if (lastValidWall && lastValidWall.src === wallObjectUrl) lastValidWall = null;
  if (wallObjectUrl) URL.revokeObjectURL(wallObjectUrl);
  wallObjectUrl = null;
  if (cfg().wallpaper.kind === 'local') commit(c => { c.wallpaper.kind = 'preset'; });
  return result;
}
const probeImage = url => new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = url; });

/* 用户资源与可丢弃网络缓存分离；默认入口不会启动网络任务。 */
const RASTER_MIME = /^image\/(?:png|jpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon)$/;
const FAVICON_MIME = /^image\/(?:png|jpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)$/;
const assetUrlCache = new Map(), orphanAssets = new Map();
async function saveShortcutIconAsset(file) {
  if (!(file instanceof Blob) || file.size > 2 * 1024 * 1024 || !RASTER_MIME.test(file.type)) return { ok: false, error: '请选择 2 MiB 以内的常见栅格图片' };
  try { const bitmap = await createImageBitmap(file); bitmap.close(); } catch { return { ok: false, error: '无法解码该图片' }; }
  const assetId = 'icon-' + uid();
  const result = await idbRun('readwrite', store => store.put(file, assetId));
  return result.ok ? { ok: true, assetId } : { ok: false, error: '无法保存图片资源' };
}
async function resolveAssetUrl(assetId) {
  if (!/^icon-[a-zA-Z0-9_-]{4,80}$/.test(assetId)) return null;
  if (assetUrlCache.has(assetId)) return assetUrlCache.get(assetId);
  const result = await idbRun('readonly', store => store.get(assetId));
  if (!result.ok || !(result.value instanceof Blob)) return null;
  /* 同一个资源的并发读取只保留一个 Object URL。 */
  if (!assetUrlCache.has(assetId)) assetUrlCache.set(assetId, URL.createObjectURL(result.value));
  return assetUrlCache.get(assetId);
}
async function pruneUnusedAssets(config) {
  const used = new Set(config.shortcuts.items.flatMap(item => item.type === 'folder' ? item.items : [item]).filter(item => item.icon && item.icon.kind === 'asset').map(item => item.icon.ref));
  const result = await idbRun('readonly', store => store.getAllKeys());
  if (!result.ok) return;
  const now = Date.now();
  for (const id of result.value) {
    if (typeof id !== 'string' || !id.startsWith('icon-')) continue;
    if (used.has(id)) { orphanAssets.delete(id); continue; }
    /* 最后一次撤销快照仍可能引用图片，保留本次会话的撤销资源。 */
    if ((typeof undo !== 'undefined' && undo && JSON.stringify(undo).includes(id)) ||
        (typeof configUndo !== 'undefined' && configUndo && JSON.stringify(configUndo).includes(id))) continue;
    if (!orphanAssets.has(id)) { orphanAssets.set(id, now); continue; }
    if (now - orphanAssets.get(id) < 5 * 60 * 1000) continue;
    const removed = await idbRun('readwrite', store => store.delete(id));
    if (removed.ok) {
      if (assetUrlCache.has(id)) URL.revokeObjectURL(assetUrlCache.get(id));
      assetUrlCache.delete(id); orphanAssets.delete(id);
    }
  }
}
async function cacheRemoteImage(key, url, maxBytes, signal) {
  try {
    const timeout = AbortSignal.timeout(key.startsWith('fav:') ? 2500 : 8000);
    const response = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) return false;
    const blob = await response.blob();
    if (!(key.startsWith('fav:') ? FAVICON_MIME : RASTER_MIME).test(blob.type) || blob.size > maxBytes) return false;
    if (blob.type !== 'image/svg+xml') { const bitmap = await createImageBitmap(blob); bitmap.close(); }
    await idbRun('readwrite', store => store.put({ blob, updatedAt: Date.now() }, key), 'cache');
    await pruneFaviconCache(); return true;
  } catch { return false; /* 跨域缓存失败不影响已经显示的图片。 */ }
}
async function pruneFaviconCache() {
  try {
    const db = await idbOpen();
    await new Promise(resolve => {
      const tx = db.transaction('cache', 'readwrite'), store = tx.objectStore('cache'), records = [];
      const request = store.openCursor(), now = Date.now();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          if (!cursor.value.updatedAt || now - cursor.value.updatedAt > (String(cursor.key).startsWith('fail:') ? 24 * 3600 * 1000 : 30 * 86400000)) cursor.delete();
          else records.push({ key: cursor.key, updatedAt: cursor.value.updatedAt });
          cursor.continue();
        } else {
          records.sort((a, b) => b.updatedAt - a.updatedAt);
          for (const record of records.slice(300)) store.delete(record.key);
        }
      };
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve(); };
    });
  } catch { /* 缓存不可用时继续使用徽章。 */ }
}
const FaviconQueue = (() => {
  const pending = [], running = new Set(), listeners = new Set(), displayed = new Map(), objectUrls = new Set(), negativeCache = new Map();
  const NEGATIVE_TTL = 24 * 3600 * 1000;
  let generation = 0;
  const emit = () => { for (const listener of listeners) listener({ active: running.size, pending: pending.length }); };
  const fallback = job => { job.avatar.dataset.iconState = 'fallback'; job.img.hidden = true; job.img.removeAttribute('src'); };
  const active = job => job.generation === generation && !job.cancelled;
  async function display(job, src) {
    if (!src || !active(job)) return false;
    const { img, avatar } = job;
    avatar.dataset.iconState = 'loading'; img.hidden = false; img.loading = 'eager'; img.referrerPolicy = 'no-referrer';
    return new Promise(resolve => {
      let done = false;
      const finish = success => {
        if (done) return; done = true; clearTimeout(timer); img.onload = img.onerror = null; job.cancel = null;
        if (active(job)) {
          if (success) avatar.dataset.iconState = 'loaded';
          else { img.hidden = true; img.removeAttribute('src'); }
        }
        resolve(success);
      };
      const timer = setTimeout(() => finish(false), 2500);
      job.cancel = () => finish(false);
      img.onload = () => finish(img.naturalWidth > 1 && img.naturalHeight > 1);
      img.onerror = () => finish(false);
      img.src = src;
      if (img.complete && img.naturalWidth) finish(img.naturalWidth > 1 && img.naturalHeight > 1);
    });
  }
  async function displayBlob(job, blob) {
    const src = URL.createObjectURL(blob); objectUrls.add(src);
    return display(job, src);
  }
  async function execute(job) {
    const { shortcut, opts } = job;
    const icon = shortcut.icon || { kind: 'auto' }, source = opts.iconSource || cfg().shortcuts.iconSource;
    if (opts.force === true && !validateUrl(shortcut.url)) {
      const host = new URL(shortcut.url).hostname;
      negativeCache.delete(host);
      await idbRun('readwrite', store => store.delete('fail:' + host), 'cache');
      if (!active(job)) return;
    }
    if (icon.kind === 'asset' || icon.kind === 'remote') {
      const src = icon.kind === 'asset' ? await resolveAssetUrl(icon.ref) : (validateUrl(icon.ref) ? null : icon.ref);
      if (!await display(job, src) && active(job)) fallback(job);
      return;
    }
    if (icon.kind === 'letter' || source === 'letter' || validateUrl(shortcut.url)) { fallback(job); return; }
    const page = new URL(shortcut.url), host = page.hostname, root = rootDomainOf(host), hosts = [...new Set([host, root])];
    const cacheKey = 'fav:' + host, failKey = 'fail:' + host;
    if (opts.force !== true) {
      for (const domain of hosts) {
        const cached = await idbRun('readonly', store => store.get('fav:' + domain), 'cache');
        const record = cached.ok && cached.value;
        if (!active(job)) return;
        if (record && record.blob instanceof Blob && FAVICON_MIME.test(record.blob.type) && record.blob.size > 0 && record.blob.size <= 2 * 1024 * 1024 &&
            Date.now() - record.updatedAt < 30 * 86400000 && await displayBlob(job, record.blob)) return;
      }
      if (!negativeCache.has(host)) {
        const failed = await idbRun('readonly', store => store.get(failKey), 'cache');
        if (failed.ok && failed.value) negativeCache.set(host, failed.value.updatedAt);
      }
      if (!active(job)) return;
      if (Date.now() - negativeCache.get(host) < NEGATIVE_TTL) { fallback(job); return; }
      negativeCache.delete(host);
    }
    let triedNetwork = false;
    if (!active(job)) return;
    if (Platform.isExtension && (cfg().shortcuts.originFetch || opts.fetchOrigin) && await Platform.hasOriginFetchPermission()) {
      if (!active(job)) return;
      triedNetwork = true;
      const fetched = await Platform.fetchOriginFavicon(shortcut.url);
      if (!active(job)) return;
      if (fetched?.ok && FAVICON_MIME.test(fetched.mime) && typeof fetched.data === 'string' && fetched.data.length <= 1398104) {
        const blob = new Blob([Uint8Array.from(atob(fetched.data), char => char.charCodeAt(0))], { type: fetched.mime });
        if (await displayBlob(job, blob)) {
          negativeCache.delete(host);
          await idbRun('readwrite', store => { store.delete(failKey); store.put({ blob, updatedAt: Date.now() }, cacheKey); }, 'cache');
          return;
        }
      }
    }
    const candidates = [];
    if (source === 'auto' && Platform.isExtension) {
      candidates.push(Platform.nativeFaviconUrl(shortcut.url, 64));
      if (root !== host) candidates.push(Platform.nativeFaviconUrl('https://' + root + '/', 64));
    } else if (!isPrivateHost(shortcut.url)) {
      if (source === 'site') {
        candidates.push(page.origin + '/favicon.ico');
        if (root !== host) candidates.push('https://' + root + '/favicon.ico');
      } else if (source === 'thirdparty') {
        const settings = cfg().shortcuts;
        for (const domain of hosts) {
          const encoded = encodeURIComponent(domain);
          if (settings.thirdPartyFavicon === 'faviconim') candidates.push('https://favicon.im/' + encoded + '?larger=true');
          else if (settings.thirdPartyFavicon === 'iowen') candidates.push('https://api.iowen.cn/favicon/' + encoded + '.png');
          else if (settings.thirdPartyFavicon === 'google') candidates.push('https://www.google.com/s2/favicons?domain=' + encoded + '&sz=64');
          else if (settings.thirdPartyFavicon === 'duckduckgo') candidates.push('https://icons.duckduckgo.com/ip3/' + encoded + '.ico');
          else if (settings.thirdPartyFavicon === 'custom') candidates.push(buildFaviconTemplateUrl(settings.customFaviconTemplate, domain === host ? shortcut.url : 'https://' + domain + '/'));
        }
        candidates.push(page.origin + '/favicon.ico');
      }
    }
    for (const url of new Set(candidates.filter(Boolean))) {
      if (!active(job)) return;
      triedNetwork = true;
      if (await display(job, url)) {
        if (!active(job)) return;
        negativeCache.delete(host);
        await idbRun('readwrite', store => store.delete(failKey), 'cache');
        void cacheRemoteImage(cacheKey, url, 2 * 1024 * 1024, job.controller.signal);
        return;
      }
    }
    if (!active(job)) return;
    fallback(job);
    if (triedNetwork) {
      const updatedAt = Date.now(); negativeCache.set(host, updatedAt);
      await idbRun('readwrite', store => store.put({ updatedAt }, failKey), 'cache');
    }
  }
  function pump() {
    while (running.size < api.maxConcurrency && pending.length) {
      const job = pending.shift(); running.add(job);
      execute(job).catch(() => { if (job.generation === generation && !job.cancelled) fallback(job); }).finally(() => { running.delete(job); emit(); pump(); });
    }
    emit();
  }
  const api = {
    maxConcurrency: 6,
    enqueue(shortcut, imgEl, avatarEl, opts = {}) {
      for (let index = pending.length - 1; index >= 0; index--) if (pending[index].img === imgEl) pending.splice(index, 1);
      for (const job of running) if (job.img === imgEl) { job.cancelled = true; job.controller.abort(); if (job.cancel) job.cancel(); }
      const job = { shortcut, img: imgEl, avatar: avatarEl, opts, generation, controller: new AbortController(), cancelled: false };
      displayed.set(shortcut.id, job); pending.push(job); pump();
    },
    async refresh(shortcut) {
      if (!validateUrl(shortcut.url)) {
        const host = new URL(shortcut.url).hostname;
        negativeCache.delete(host);
        await idbRun('readwrite', store => { store.delete('fail:' + host); store.delete('fav:' + host); store.delete('fav:' + rootDomainOf(host)); }, 'cache');
      }
      const job = displayed.get(shortcut.id);
      if (job) api.enqueue(shortcut, job.img, job.avatar, { ...job.opts, force: true });
    },
    async clearNegativeCache() {
      negativeCache.clear();
      const result = await idbRun('readonly', store => store.getAllKeys(), 'cache');
      if (!result.ok) return result;
      return idbRun('readwrite', store => { for (const key of result.value) if (typeof key === 'string' && key.startsWith('fail:')) store.delete(key); }, 'cache');
    },
    cancelAll() {
      generation++; pending.length = 0;
      for (const job of running) { job.cancelled = true; job.controller.abort(); if (job.cancel) job.cancel(); fallback(job); }
      displayed.clear();
      for (const url of objectUrls) URL.revokeObjectURL(url);
      objectUrls.clear(); emit();
    },
    activeCount: () => running.size,
    onStateChange(fn) { if (typeof fn !== 'function') throw new TypeError('监听器必须是函数'); listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
})();

async function collectBackupAssets(config) {
  const ids = new Set();
  if (config.wallpaper.kind === 'local') ids.add('wallpaper');
  for (const item of config.shortcuts.items.flatMap(item => item.type === 'folder' ? item.items : [item])) if (item.icon && item.icon.kind === 'asset') ids.add(item.icon.ref);
  const assets = {}; let totalBytes = 0;
  for (const id of ids) {
    const result = await idbRun('readonly', store => store.get(id));
    if (!result.ok || !(result.value instanceof Blob)) return { ok: false, assets, totalBytes, error: '找不到本地资源：' + id };
    totalBytes += result.value.size;
    if (totalBytes > 15 * 1024 * 1024) return { ok: false, assets, totalBytes, error: '本地资源合计超过 15 MiB 备份上限' };
    const buffer = new Uint8Array(await result.value.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < buffer.length; offset += 32768) binary += String.fromCharCode(...buffer.subarray(offset, offset + 32768));
    assets[id] = { mime: result.value.type, data: btoa(binary) };
  }
  return { ok: true, assets, totalBytes };
}
async function restoreBackupAssets(assetsMap) {
  const parsed = parseFullBackup(JSON.stringify({ schemaVersion: 1, type: 'startpage-config', config: defaultConfig(), assets: assetsMap }));
  if (!parsed.ok) return parsed;
  const blobs = [];
  for (const [id, asset] of Object.entries(parsed.assets)) {
    const bytes = Uint8Array.from(atob(asset.data), char => char.charCodeAt(0)), blob = new Blob([bytes], { type: asset.mime });
    try { const bitmap = await createImageBitmap(blob); bitmap.close(); } catch { return { ok: false, error: '资源无法解码：' + id }; }
    blobs.push([id, blob]);
  }
  /* 全部解码成功后用单一事务恢复，避免部分资源覆盖旧备份。 */
  const saved = await idbRun('readwrite', store => { for (const [id, blob] of blobs) store.put(blob, id); });
  if (!saved.ok) return { ok: false, error: '无法保存备份资源' };
  for (const url of assetUrlCache.values()) URL.revokeObjectURL(url);
  assetUrlCache.clear();
  const wallpaper = blobs.find(([id]) => id === 'wallpaper');
  if (wallpaper) { if (wallObjectUrl) URL.revokeObjectURL(wallObjectUrl); wallObjectUrl = URL.createObjectURL(wallpaper[1]); }
  return { ok: true, assetCount: blobs.length };
}

/* ════════════ 8. 时钟（关闭时停止计时） ════════════ */
let clockTimer = 0, clockKey = '', clockAria = '';
function clockParts(now, c) {
  let hr = now.getHours();
  const english = cfg().appearance.locale === 'en';
  const ampm = hr < 12 ? (english ? 'AM' : '上午') : (english ? 'PM' : '下午');
  if (c.hour12) hr = hr % 12 || 12;
  const two = n => String(n).padStart(2, '0');
  const digits = [...two(hr), ...two(now.getMinutes())];
  if (c.seconds) digits.push(...two(now.getSeconds()));
  return { digits, ampm: c.hour12 ? ampm : '' };
}
function formatDate(d, fmt) {
  if (fmt === 'numeric') return new Intl.DateTimeFormat(cfg().appearance.locale || 'zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return new Intl.DateTimeFormat(cfg().appearance.locale || 'zh-CN', { month: 'long', day: 'numeric', weekday: fmt === 'short' ? 'short' : 'long' }).format(d);
}
function renderClock() {
  const c = cfg().clock;
  clearTimeout(clockTimer);
  if (!c.show || !$('#clock')) { clockKey = ''; return; }
  const now = new Date(), parts = clockParts(now, c);
  const key = parts.digits.join('') + '|' + parts.ampm + '|' + c.font;
  if (key !== clockKey) { clockKey = key; paintClock(parts, c); }
  const dateText = c.showDate ? formatDate(now, c.dateFormat) : '';
  const dateEl = $('#clock-date');
  if (dateEl.textContent !== dateText) dateEl.textContent = dateText;
  $('#clock').dataset.font = c.font;
  const aria = '现在 ' + parts.digits.slice(0, 2).join('') + ':' + parts.digits.slice(2, 4).join('') + (parts.ampm ? ' ' + parts.ampm : '') + (dateText ? '，' + dateText : '');
  if (aria !== clockAria) { clockAria = aria; $('#w-clock').setAttribute('aria-label', aria); }
  const wait = c.seconds ? 1000 - now.getMilliseconds() : 60000 - (now.getSeconds() * 1000 + now.getMilliseconds());
  clockTimer = setTimeout(renderClock, Math.max(60, wait + 8));
}
function paintClock(parts, c) {
  const row = $('#clock-row'), tiles = $$('.dtile', row);
  if (tiles.length !== parts.digits.length || Boolean($('.clock__ampm', row)) !== Boolean(parts.ampm)) {
    const frag = document.createDocumentFragment();
    if (parts.ampm) frag.append(h('span', { class: 'clock__ampm' }, parts.ampm));
    parts.digits.forEach((d, i) => {
      if (i === 2 || (c.seconds && i === 4)) frag.append(h('span', { class: 'clock__colon' }, ':'));
      frag.append(h('span', { class: 'dtile' }, h('span', { class: 'digit' }, d)));
    });
    row.replaceChildren(frag);
    return;
  }
  const ampmEl = $('.clock__ampm', row);
  if (ampmEl && ampmEl.textContent !== parts.ampm) ampmEl.textContent = parts.ampm;
  tiles.forEach((tile, i) => {
    const cur = $('.digit:not(.digit--out)', tile);
    if (!cur || cur.textContent !== parts.digits[i]) rollDigit(tile, parts.digits[i]);
  });
}
function rollDigit(tile, next) {
  const old = $('.digit:not(.digit--out)', tile);
  if (!old || reduced()) { tile.replaceChildren(h('span', { class: 'digit' }, next)); return; }
  old.classList.add('digit--out');
  const fresh = h('span', { class: 'digit digit--in' }, next);
  tile.append(fresh);
  const done = () => { if (old.isConnected) old.remove(); fresh.classList.remove('digit--in'); };
  fresh.addEventListener('animationend', done, { once: true });
  setTimeout(done, 700);
}
