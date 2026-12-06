'use strict';
/* 开发者显式加载此脚本后才注册；注册不会启用组件或创建定时任务。 */
StartpageCore.registerWidget({
  id: 'example.countdown', version: 1, enabled: false,
  defaultConfig: { enabled: false, title: '下一个目标', date: '2030-01-01' },
  validate(value) {
    if (!value || typeof value !== 'object' || typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isFinite(Date.parse(value.date))) throw new TypeError('date 必须为有效的 YYYY-MM-DD 日期');
    return { enabled: value.enabled === true, title: typeof value.title === 'string' ? value.title.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 80) : '下一个目标', date: value.date };
  },
  async load() {
    return { default: ({ config }) => {
      const element = document.createElement('section');
      element.className = 'widget example-countdown';
      const title = document.createElement('strong'), remaining = document.createElement('p');
      title.textContent = config.title;
      const days = Math.max(0, Math.ceil((new Date(config.date + 'T00:00:00').getTime() - Date.now()) / 86400000));
      remaining.textContent = days + ' 天';
      element.append(title, remaining); return element;
    } };
  },
});
