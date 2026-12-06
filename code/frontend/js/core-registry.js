'use strict';
const StartpageCore = (() => {
  const widgets = new Map(), actions = new Map(), searches = new Map(), data = new Map();
  function register(map, definition, methods) {
    if (!definition || typeof definition !== 'object' || Array.isArray(definition) || typeof definition.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(definition.id)) throw new TypeError('扩展 id 格式无效');
    for (const method of methods) if (typeof definition[method] !== 'function') throw new TypeError(definition.id + ' 缺少方法 ' + method);
    if (map.has(definition.id)) throw new Error('重复的扩展 id：' + definition.id);
    const result = Object.freeze({ ...definition }); map.set(result.id, result); return result;
  }
  return Object.freeze({
    registerWidget(def) {
      if (!def || !Number.isInteger(def.version) || def.version < 1 || !Object.prototype.hasOwnProperty.call(def, 'defaultConfig')) throw new TypeError('Widget 需要正整数 version 与 defaultConfig');
      return register(widgets, def, ['validate', 'load']);
    },
    unregisterWidget: id => widgets.delete(id), getWidget: id => widgets.get(id), listWidgets: () => [...widgets.values()],
    registerAction: def => register(actions, def, ['validate', 'run']),
    unregisterAction: id => actions.delete(id), getAction: id => actions.get(id), hasAction: id => actions.has(id), listActions: () => [...actions.values()],
    runAction(id, params, ctx) {
      const action = actions.get(id);
      if (!action) return false;
      if (ctx && ctx.signal && ctx.signal.aborted) return false;
      return action.run(action.validate(params), ctx);
    },
    registerSearchProvider(provider) {
      if (!provider || !['redirect', 'local', 'api'].includes(provider.mode)) throw new TypeError('SearchProvider mode 无效');
      return register(searches, provider, provider.mode === 'redirect' ? ['buildUrl'] : ['search']);
    },
    unregisterSearchProvider: id => searches.delete(id), getSearchProvider: id => searches.get(id),
    listSearchProviders: mode => [...searches.values()].filter(provider => mode === undefined || provider.mode === mode),
    registerDataProvider: provider => register(data, provider, ['query']),
    unregisterDataProvider: id => data.delete(id), getDataProvider: id => data.get(id), listDataProviders: () => [...data.values()],
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StartpageCore;
