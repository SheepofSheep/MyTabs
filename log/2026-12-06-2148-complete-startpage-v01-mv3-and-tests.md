# 完成浏览器起始页 v0.1 全量功能、MV3 扩展打包与自动化验收

- 日期：2026-12-06 21:48（UTC+8）
- 执行人：Gemini 4 Neon High（前端 UI / 交互 / 文案 / 视觉 / 文档）× GPT-6.1 Sol High（核心逻辑 / MV3 运行时 / 存储与缓存 / 构建与测试）
- 状态：已完成

## 解决了什么问题

仓库此前仅有前端 Web 静态 Demo（`起始页 · Demo`），距离 `message/PRD.md` 与 `message/DEVELOPMENT.md` 定义的 v0.1 首版验收目标仍有若干关键缺口：

1. **缺少 Chrome / Edge Manifest V3 扩展发布形态**：无 `manifest.json`、无轻量 `background.js`、无独立选项页 `options.html`、`index.html` 含内联 `<script>` 不满足 MV3 严格 CSP、缺少多尺寸 PNG 扩展图标及扩展打包发布脚本。
2. **平台能力与存储健壮性不足**：未封装扩展/Web 双端平台适配层（`chrome.storage.local` 串行写入队列、跨标签同步、真实后台标签页 `chrome.tabs.create({ active: false })`、扩展内置 `_favicon/` 原生图标），缺少更高 `schemaVersion` 只读保护与修订号冲突校验。
3. **功能与安全细节缺口**：缺少壁纸九宫格锚点位置配置、网络壁纸 IndexedDB 缓存与拒绝远程 SVG、搜索框透明度控制、快捷方式本地自定义图标上传（`asset`）与手动重新获取图标、并发限流 Favicon 队列与内网地址后台请求隔离、JSON 导入疑似凭据参数安全提醒与文件夹计数预览、未知动作保留与「待修复绑定」告警、文本选择手势保护、包含本地资源的完整备份往返，以及简中/繁中/英文国际化切换。
4. **缺少可扩展架构与自动化验证体系**：未实现 `StartpageCore` 注册表与可运行二次开发示例，也缺少单元、安全、真实浏览器 E2E 与首屏 gzip 体积预算验证脚本。

## 是怎么解决的

严格按分工完成全量实现（本地优先、零第三方运行时依赖、无强制后端、默认零外部网络请求）：

### 1. 核心逻辑、MV3 运行时、存储缓存与构建脚本（GPT-6.1 Sol High）

- **MV3 扩展运行时与严格 CSP**：新增 `code/frontend/manifest.json`（最小权限 `storage` + `favicon`、`newtab` 覆写、`options_page`、`script-src 'self'`）、`code/frontend/background.js`（点击工具栏图标直达选项页）与同步 `<head>` 防闪烁脚本 `code/frontend/js/boot.js`（彻底消除内联脚本）。
- **双端平台适配与可扩展注册表**：
  - 新增 `code/frontend/js/platform.js`（`Platform`），统一 `chrome.storage.local` + `localStorage` 镜像串行写入队列、跨标签同步、后台标签页打开（Web 自动降级提示）与 `_favicon/` 原生图标能力。
  - 新增 `code/frontend/js/core-registry.js`（`StartpageCore`），提供 Widget / Action / SearchProvider / DataProvider 四类注册表与 `AbortSignal` 支持，并新增 `code/frontend/examples/` 下可运行的 `countdown-widget.js` 与 `github-api-search.js` 示例（默认不加载、零外部请求）。
- **纯函数校验、迁移与完整备份**：升级 `code/frontend/js/pure-core.js`（同时兼容浏览器经典脚本与 Node CommonJS 导出 27 项纯函数），新增 `validateWallpaperUrl`（拒绝远程 SVG）、`isPrivateHost`（私网隔离）、`detectSuspiciousQuery`（凭据参数告警）、原型污染与控制字符拦截、`migrateEnvelope`（高版本拒绝覆盖）、`detectInteractionConflicts`（保留未知动作并上报冲突）及 `buildFullBackup` / `parseFullBackup`（支持可选 Base64 内嵌本地资产、拒绝 `blob:` URL 与 SVG 资产、剔除敏感键）。
- **IndexedDB v2 资源库与并发 Favicon 队列**：升级 `code/frontend/js/store-media.js`，引入 `commitWithRevision` 异步修订号原子提交、`hydrateStorage` 跨标签订阅、网络壁纸缓存与上次有效壁纸回退、本地快捷方式图标上传/对象 URL 管理/孤儿资源安全回收（保留 `undo`/`configUndo` 快照）、并发上限 3 且可取消的 `FaviconQueue`、300 条 / 30 天 TTL 缓存清理，以及完整备份资产打包与恢复。
- **零依赖构建与打包**：新增 `code/package.json` 与 `code/scripts/build-extension.mjs`，自动校验 18 个经典脚本语法及 MV3/HTML CSP、确定性生成 16/32/48/128 PNG 图标同步至 `logo/` 与 `code/frontend/icons/`、产出 `code/dist/extension/` 与 `code/dist/browser-startpage-mv3.zip`（27 个文件），并校验首屏 JS gzip ≤ 100 KiB 预算。

### 2. 前端 UI、交互体验、视觉图标与多语言文案（Gemini 4 Neon High）

- **多语言文案系统**：新增 `code/frontend/js/locales.js`（`zh-CN` / `zh-TW` / `en`）与 `t()`、`applyI18n()`，支持在「设置 → 外观与时钟」中无刷新切换全站界面文案与时钟日期格式，移除「Demo」字样。
- **品牌标志与独立选项页**：升级 `logo/logo-primary.svg` 与 `logo/logo-mark-32.svg`；新建 `code/frontend/options.html` 全屏设置工作台并在 `app.js` 兼容 `newtab` 与 `options` 双入口，确保即使清空全部手势/隐藏设置入口，用户仍可通过扩展工具栏、选项页或 `Ctrl + ,` 安全恢复。
- **新控件与交互细节**：
  - 壁纸九宫格锚点位置选择器（`.pos-grid` / `.pos-dot`）与搜索框透明度滑块（`--search-opacity`）。
  - 快捷方式编辑器新增「本地图片」上传与实时缩略图预览、「重新获取」按钮，磁贴右键/更多菜单新增「重新获取图标」；图标来源支持 `自动 / 本地徽章 / 站点图标 / 第三方服务（显式 opt-in）`。
  - 交互设置新增未知动作「待修复」告警横幅与选项标记，手势判定补充文本选择保护，且未知动作不执行也不拦截浏览器原生行为。
  - 数据设置导入预览展示文件夹新建/合并统计与疑似凭据安全提醒（`.import__warn`），提交使用异步 `commitWithRevision`；完整备份新增可选「包含本地壁纸与自定义图标」复选框。

### 3. 自动化测试套件与文档同步

- 由 GPT-6.1 Sol High 编写零依赖 `code/tests/unit.test.mjs`（43 项单元与安全测试）与 `code/tests/e2e.mjs`（基于真实无头 Chrome CDP 的 9 组 64 条端到端测试）。
- 同步更新根 `README.md`、`code/README.md`、`code/frontend/README.md`、`code/backend/README.md` 与 `logo/README.md`。

## 目前的状态

已完成。全部 18 个脚本语法与 MV3/CSP 检查、43 项单元/安全测试、9 组 64 条真实 Chrome CDP E2E 测试（覆盖 HTTP、`options.html` 与 `file://`）、MV3 扩展构建与 ZIP 打包、首屏 gzip 体积预算全部通过（0 失败、0 控制台错误、0 外部默认请求）。

## 改动文件

- `code/frontend/manifest.json`：新增 Chrome / Edge Manifest V3 清单
- `code/frontend/background.js`：新增轻量 MV3 Service Worker
- `code/frontend/index.html`：移除内联脚本与 Demo 文案，接入 `boot.js`、`locales.js`、`platform.js`、`core-registry.js`
- `code/frontend/options.html`：新增独立扩展选项页（全屏设置工作台）
- `code/frontend/icons/icon-{16,32,48,128}.png`、`logo/icon-{16,32,48,128}.png`、`logo/logo-primary.svg`、`logo/logo-mark-32.svg`：升级品牌 SVG 并生成 4 尺寸扩展 PNG 图标
- `code/frontend/js/boot.js`：新增同步防闪烁启动脚本
- `code/frontend/js/locales.js`：新增简体中文 / 繁體中文 / English 多语言字典
- `code/frontend/js/platform.js`：新增 MV3 / Web 平台适配与串行存储服务
- `code/frontend/js/core-registry.js`：新增 `StartpageCore` 二次开发注册表
- `code/frontend/js/pure-core.js`：扩展校验、私网检测、凭据告警、未知动作冲突、高版本保护、完整备份与 CommonJS 导出
- `code/frontend/js/store-media.js`：升级 IndexedDB v2、修订号原子提交、壁纸缓存回退、本地图标资产与并发 `FaviconQueue`
- `code/frontend/js/constants.js`、`utils.js`、`search.js`、`shortcuts.js`、`menus-dialogs.js`、`settings-controls.js`、`settings-sections.js`、`app.js`：整合平台导航、Favicon 队列、本地图标上传、九宫格位置、透明度、多语言切换、未知动作提示、含资源备份与双入口启动
- `code/frontend/styles/tokens.css`、`stage.css`、`overlays.css`：新增透明度变量、告警色令牌、九宫格锚点选择器、告警横幅、图标预览与 `options.html` 布局样式
- `code/frontend/examples/countdown-widget.js`、`github-api-search.js`、`README.md`：新增可运行二次开发示例与说明
- `code/package.json`、`code/scripts/build-extension.mjs`：新增零依赖构建、图标生成、ZIP 打包与体积检查脚本
- `code/tests/unit.test.mjs`、`code/tests/e2e.mjs`：新增单元/安全测试与真实浏览器 CDP E2E 测试
- `README.md`、`code/README.md`、`code/frontend/README.md`、`code/backend/README.md`、`logo/README.md`：同步项目与目录说明文档

## 验证记录

- `cd code && npm run check`：通过（18 个经典脚本语法、MV3 清单与 HTML CSP 零内联脚本检查通过）
- `cd code && npm run test:unit`：通过（43/43 项全部通过，耗时 128.85 ms）
- `cd code && npm run test:e2e`：通过（Chrome 158 / Node v24.14.1 / win32 x64；9 组 64 条断言全部通过，耗时 2498.4 ms；单次冷启动可交互 95.1 ms，20 个本地请求、0 外部请求、0 控制台错误、0 未捕获异常；HTTP、`options.html` 与 `file://` 均通过）
- `cd code && npm run build`：通过（生成 `code/dist/extension` 与 `code/dist/browser-startpage-mv3.zip` 共 27 个文件；首屏 JS gzip 总计 **80.40 KiB** ≤ 100 KiB 预算，CSS gzip 总计 **17.87 KiB**）
- `git diff --check` 与 `git status --short --branch`：无空白格式问题，构建产物 `code/dist/` 已被 `.gitignore` 正常忽略，未改动工作区此前已有的其他状态

## 备注与后续事项

- 本次实测的 95.1 ms 为单次本地冷启动采样值，非多设备多轮 P95 压测结果；正式公开发布前可在目标终端记录多轮冷/热启动 P95 基线，并在 Chrome/Edge `chrome://extensions/` 手动加载 `code/dist/extension` 进行一次真机新标签页与工具栏图标点击抽检。
- 工作区此前已存在的 `log/2026-12-04-*.md` 删除状态与 `.taste-skill/` 保留原状未覆盖。
