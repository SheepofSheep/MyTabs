# 源码扩展示例

页面使用经典外部脚本，依次加载 `utils.js`、`constants.js`、`pure-core.js`、`platform.js`、`core-registry.js` 和业务模块。无需安装依赖；`file://`、HTTP 与 Chrome/Edge MV3 使用相同源码。

`StartpageCore` 提供 Widget、Action、SearchProvider、DataProvider 四种注册表。注册时校验 ID、必需方法和类型；重复 ID 会报错。通过对应的 `get*`、`list*`、`unregister*` 方法查询和移除。动作先 `validate(params)` 再 `run(params, context)`，未知动作不执行。搜索支持 `redirect`、`local`、`api`；数据提供器实现 `query(input, { signal })`。

在本地源码的 HTML 中、`core-registry.js` 之后添加外部脚本，例如 `<script defer src="examples/countdown-widget.js"></script>`。示例默认关闭，发布打包默认不包含 examples；要发布扩展模块，请将选中的示例移入 `js/` 并显式加入 HTML 脚本列表。

倒计时示例可在开发者控制台运行：

```js
const widget = StartpageCore.getWidget('example.countdown');
const config = widget.validate({ enabled: true, title: '下一个目标', date: '2030-01-01' });
const { default: render } = await widget.load();
document.querySelector('#stage').append(render({ config }));
```

GitHub 示例仅在明确调用时访问公开 API：

```js
const controller = new AbortController();
const results = await StartpageCore.getSearchProvider('example.github-api').search('browser startpage', { signal: controller.signal });
// 通过 textContent 渲染 title/description；关闭结果界面时 controller.abort()。
```

网络模块必须由用户显式启用；处理取消、超时、速率限制与 CORS，不能绕过站点授权。扩展访问受限 API 时，开发者须单独声明最小站点权限并解释用途。不要增加默认 host permissions，不把密钥混入基础配置、备份或日志。导入 JSON 只作为数据，不执行脚本；禁用内联脚本、远程脚本、eval 和 Function 构造器。图片仅接受可解码的安全栅格格式，运行时 Object URL 不写入配置。组件卸载时清理自己的定时器、监听器和请求。
