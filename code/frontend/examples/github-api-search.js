'use strict';
/* 只注册，不自动请求。调用 search() 才访问 GitHub；无密钥、无轮询。 */
StartpageCore.registerSearchProvider({
  id: 'example.github-api', mode: 'api', enabled: false,
  async search(query, ctx = {}) {
    if (typeof query !== 'string' || !query.trim()) return [];
    const signal = ctx.signal ? AbortSignal.any([ctx.signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000);
    const response = await fetch('https://api.github.com/search/repositories?q=' + encodeURIComponent(query.trim().slice(0, 256)) + '&per_page=8', {
      signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/vnd.github+json' },
    });
    if (response.status === 403 || response.status === 429) {
      const error = new Error('GitHub 请求受限，请稍后重试。');
      error.code = 'rate-limit'; error.retryAfter = response.headers.get('retry-after'); throw error;
    }
    if (!response.ok) throw new Error('GitHub 请求失败（HTTP ' + response.status + '）');
    const body = await response.json();
    if (!body || !Array.isArray(body.items)) throw new Error('GitHub 返回的数据格式无效');
    const text = (value, max) => typeof value === 'string' ? value.replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, max) : '';
    return body.items.slice(0, 8).filter(item => item && typeof item === 'object' && typeof item.html_url === 'string' && !validateUrl(item.html_url) && new URL(item.html_url).hostname === 'github.com').map(item => ({
      id: String(item.id), title: text(item.full_name, 120), url: item.html_url, description: text(item.description, 240),
    }));
  },
});
