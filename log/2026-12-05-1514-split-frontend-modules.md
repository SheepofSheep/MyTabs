# 拆分前端单文件为原生模块化目录并精简开工必读规范

- 日期：2026-12-05 15:14（UTC+8）
- 执行人：Antigravity Agent
- 状态：已完成

## 解决了什么问题

`code/frontend/index.html` 原为 2,864 行（约 187 KB）的单文件巨石，叠加 `agents.md` 开工强制通读全部 `message/*.md`（约 47 KB）与大型前端 Skill 时，容易在尚未动笔改代码前就把上下文推高到 235K tokens 以上；随后模型在单轮尝试输出超大改动（8K–10K output tokens）时频繁触发 2–3.5 分钟 SSE 流式断流（`unexpected EOF`），表现为「长时间思考不干活」。

需要将前端拆分为职责清晰的小文件，同时保持零构建、零依赖、兼容 `file://` 直接打开与静态 HTTP 访问，并精简 `agents.md` 开工阅读策略。

## 是怎么解决的

1. **保持 `file://` 与 HTTP 双兼容**：放弃会触发 `file://` CORS 报错的 `<script type="module">`，采用 4 个 `<link rel="stylesheet">` + 11 个按依赖顺序排列的 `<script defer>`；保留 `<head>` 中 15 行内联主题防闪烁脚本。
2. **按原有清晰分段无损拆分 `HEAD:code/frontend/index.html`**（单文件均控制在 84–320 行）：
   - `code/frontend/index.html`（174 行）：语义化骨架与资源引入。
   - `code/frontend/styles/`：`tokens.css`、`stage.css`、`overlays.css`、`motion.css`（4 个样式模块）。
   - `code/frontend/js/`：`utils.js`、`constants.js`、`pure-core.js`、`store-media.js`、`search.js`、`shortcuts.js`、`menus-dialogs.js`、`layout.js`、`settings-controls.js`、`settings-sections.js`、`app.js`（11 个脚本模块）。
3. **精简协作规范与更新目录说明**：
   - 更新 `code/frontend/README.md`，补充模块清单，方便后续按需定位单文件修改。
   - 调整 `agents.md` 与 `message/README.md`，将 `PRD.md` / `DEVELOPMENT.md` 改为按任务相关性定向检索阅读，避免每轮开工先消耗 ~40K tokens。

## 目前的状态

已完成。全部 11 个 JS 模块通过 `node --check` 语法检查，且在无头 Chromium 中同时通过 `http://127.0.0.1` 与 `file://` 两种加载方式的渲染、搜索建议、快捷方式浮层、设置抽屉与纯函数回归校验，0 控制台报错、0 资源加载失败。

## 改动文件

- `code/frontend/index.html`：拆分为精简骨架并引入模块 CSS/JS（174 行）
- `code/frontend/styles/tokens.css`：提取设计令牌与基础样式（85 行）
- `code/frontend/styles/stage.css`：提取壁纸、舞台、搜索、网格、底栏与时钟样式（113 行）
- `code/frontend/styles/overlays.css`：提取浮层、表单、设置抽屉、菜单与通知样式（189 行）
- `code/frontend/styles/motion.css`：提取布局编辑、动效、响应式与无障碍样式（106 行）
- `code/frontend/js/utils.js`：DOM/路径/图标/读屏工具（84 行）
- `code/frontend/js/constants.js`：静态常量与默认数据（122 行）
- `code/frontend/js/pure-core.js`：网址校验、搜索路由、导入导出与配置清洗纯函数（320 行）
- `code/frontend/js/store-media.js`：持久化、顶层退出、主题/壁纸/IndexedDB 与时钟（222 行）
- `code/frontend/js/search.js`：搜索路由、路线行与本地建议（126 行）
- `code/frontend/js/shortcuts.js`：快捷方式磁贴/网格/浮层、FLIP、撤销与拖拽（293 行）
- `code/frontend/js/menus-dialogs.js`：引擎列表、磁贴菜单、编辑器、确认框与通知（315 行）
- `code/frontend/js/layout.js`：舞台布局与编辑模式（125 行）
- `code/frontend/js/settings-controls.js`：设置控件工厂与状态同步（96 行）
- `code/frontend/js/settings-sections.js`：设置分组面板与复制/下载工具（300 行）
- `code/frontend/js/app.js`：手势/快捷键绑定、渲染总入口与初始化（211 行）
- `code/frontend/README.md`：更新前端模块化结构与打开说明
- `agents.md`、`message/README.md`：将长文档改为按需查阅，降低开工上下文开销

## 验证记录

- `node --check code/frontend/js/*.js`：全部 11 个脚本通过，0 错误
- 无头 Chromium（Playwright）访问 `http://127.0.0.1:<port>/index.html`：`ready=true`、`--accent=#f2a20c`、搜索建议 2 条、快捷方式浮层正常打开（8 项）、设置抽屉正常打开、纯函数断言通过，`errors=[]`
- 无头 Chromium（Playwright）访问 `file:///E:/AAZ-StudyProfileslib/BrowserBegainer/code/frontend/index.html`：同上全部通过，`errors=[]`

## 备注与后续事项

- 工作区中此前存在的 `log/2026-12-04-1950-bootstrap-project-structure.md` 与 `log/2026-12-04-2137-frontend-startpage-demo.md` 的删除状态未做回退处理，保留原有工作区状态供用户自行决定是否恢复。
