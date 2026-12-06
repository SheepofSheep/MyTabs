'use strict';
importScripts('js/pure-core.js');
chrome.action.onClicked.addListener(() => { chrome.runtime.openOptionsPage(); });

/* 同时用于 HTML 前缀和图标，限制读取量而非在下载完大文件后截断。 */
async function readFaviconBytes(response, limit, rejectOversize = false) {
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const remaining = limit - size;
    chunks.push(value.subarray(0, remaining)); size += Math.min(value.length, remaining);
    if (size === limit) {
      if (rejectOversize && value.length <= remaining) {
        const next = await reader.read();
        if (next.done) break;
      }
      await reader.cancel();
      if (rejectOversize) throw new Error('图标超过大小上限');
      break;
    }
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== 'mytabs.fetchOriginFavicon') return;
  (async () => {
    const error = validateUrl(msg.url);
    if (error) return { ok: false, error };
    const response = await fetch(msg.url, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(4000) });
    if (!response.ok || validateUrl(response.url)) return { ok: false, error: '未找到可用的原站图标' };
    const html = new TextDecoder().decode(await readFaviconBytes(response, 131072));
    const head = (html.match(/<head\b[^>]*>([\s\S]*?)(?:<\/head\s*>|$)/i)?.[1] || html.split(/<body\b/i)[0])
      .replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
    const candidates = [];
    for (const link of head.matchAll(/<link\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
      const attrs = {};
      for (const attr of link[0].matchAll(/([^\s=<>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[attr[1].toLowerCase()] = attr[2] ?? attr[3] ?? attr[4];
      const rel = (attrs.rel || '').toLowerCase().split(/\s+/);
      if (!rel.some(value => value === 'icon' || value === 'apple-touch-icon' || value === 'apple-touch-icon-precomposed') || !attrs.href) continue;
      const href = attrs.href.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, entity => {
        const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>' };
        if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
        const point = entity[2].toLowerCase() === 'x' ? parseInt(entity.slice(3, -1), 16) : Number(entity.slice(2, -1));
        return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
      });
      let url;
      try { url = new URL(href, response.url).href; } catch { continue; }
      if (validateUrl(url)) continue;
      const sizes = [...(attrs.sizes || '').matchAll(/(\d+)x(\d+)/gi)].map(size => Math.min(Number(size[1]), Number(size[2])));
      const score = (rel.some(value => value.startsWith('apple-touch-icon')) ? 100 : 0) +
        (sizes.some(size => size >= 32) ? 50 : 0) + (/\.(?:png|webp|svg)(?:[?#]|$)/i.test(url) || /image\/(?:png|webp|svg\+xml)/i.test(attrs.type || '') ? 30 : 0) -
        (sizes.length && Math.max(...sizes) <= 16 ? 20 : 0);
      candidates.push({ url, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    const page = new URL(response.url), root = rootDomainOf(page.hostname);
    candidates.push({ url: page.origin + '/favicon.ico' });
    if (root !== page.hostname) candidates.push({ url: 'https://' + root + '/favicon.ico' });
    for (const url of [...new Set(candidates.map(candidate => candidate.url))].slice(0, 4)) {
      try {
        const res = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(3000) });
        if (!res.ok || Number(res.headers.get('content-length')) > 1048576) continue;
        let mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const octet = mime === 'application/octet-stream' && /\.(?:ico|png)$/i.test(new URL(url).pathname);
        if (!/^image\/(?:png|jpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)$/.test(mime) && !octet) continue;
        const bytes = await readFaviconBytes(res, 1048576, true);
        if (!bytes.length) continue;
        if (octet) {
          const prefix = String.fromCharCode(...bytes.subarray(0, 12));
          mime = bytes.length >= 8 && prefix.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png' :
            bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0 ? 'image/x-icon' :
            /^GIF8[79]a/.test(prefix) ? 'image/gif' :
            bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' :
            prefix.startsWith('RIFF') && prefix.slice(8, 12) === 'WEBP' ? 'image/webp' : '';
          if (!mime) continue;
        }
        let binary = '';
        for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
        return { ok: true, mime, data: btoa(binary), sourceUrl: res.url || url };
      } catch { /* 当前候选失败时继续下一项。 */ }
    }
    return { ok: false, error: '未找到可用的原站图标' };
  })().then(sendResponse, () => sendResponse({ ok: false, error: '未找到可用的原站图标' }));
  return true;
});
