# 前端美学与自定义度升级、图标重叠修复及可开关非线性动画

- 日期：2026-12-05 21:38（UTC+8）
- 执行人：Antigravity Agent
- 状态：已完成

## 解决了什么问题

1. **Bug 1（图标与首字母同时出现）**：在 `code/frontend/js/shortcuts.js` 的 `avatar()` 中，`.avatar` 使用 `display: grid` 并同时直接包含首字母文本节点与 `<img>` 节点，既导致二者被排入两个网格行同时显示，也在透明 favicon 加载后让首字母透出在图标背后。
2. **无图标时的占位过于简陋**：原先无法获取站点图标时仅渲染一个大号单字母，视觉单调且缺乏辨识度。
3. **搜索栏与设置入口自定义不足**：需要明确支持关闭（或精简）搜索栏侧边搜索引擎按钮，并将设置图标默认融入搜索栏，同时支持切换为右下悬浮或完全隐藏关闭。
4. **整体美学、交互与可开关丝滑非线性动效**：原有底部 56px 实底通栏割裂了全屏壁纸体验；整体视觉材质与非线性弹簧动效不足，且需要保持轻量高性能与零外部依赖。

## 是怎么解决的

1. **修复图标与回退层重叠（Bug 1）**：
   - 将回退图形封装到 `.avatar__fallback`，与 `.avatar__img` 共同置于 `grid-area: 1 / 1`，并通过 `data-icon-state="fallback | loading | loaded"` 互斥控制状态。
   - 图片加载完成且校验 `naturalWidth > 1 && naturalHeight > 1` 后切换为 `loaded`，彻底隐藏 `.avatar__fallback`（`display: none`），并为真实图标提供中性高对比底板（`--icon-loaded-bg`）与居中留白，杜绝透明或深色 favicon 在深浅主题下重叠或不可见；加载失败或坏图时自动移除 `<img>` 并回退。
2. **重构无图标回退表现形式（3 种可选样式）**：
   - 在 `code/frontend/js/utils.js` 与 `code/frontend/js/shortcuts.js` 中新增语义/几何微标识别（代码分支、终端、罗盘、AI 星标、影音、音乐、阅读等 + 6 种确定性几何符号）、6 种极轻 SVG 几何暗纹与 FNV-1a 色相分布。
   - 提供三种回退形态并可在「设置 → 快捷方式 → 无图标时样式」实时切换：
     - `emblem`（几何徽章，默认）：双色 OKLCH 谐调底板 + 微弱几何暗纹 + 居中语义/几何微标；
     - `monogram`（铭牌标签）：导视牌底板 + 顶部彩色线路条 + 小号等宽缩略码；
     - `glyph`（极简符号）：中性底板 + 细线符号 + 彩色角标圆点。
3. **搜索栏与设置入口高自定义化**：
   - 新增 `search.engineDisplay`（`full` 完整 / `compact` 仅图标 / `off` 关闭），兼容迁移旧配置中的 `search.showEngine: false`；关闭后搜索栏自动调整左侧留白，前缀搜索（如 `gh react`）仍完全可用。
   - 新增 `search.showGo` 开关，可按需隐藏右侧提交箭头按钮。
   - 在 `#search-form` 内集成 `#search-settings-btn`，并新增 `appearance.settingsEntry`（`search` 融入搜索栏 / `corner` 右下悬浮 / `hidden` 隐藏关闭）；当搜索栏隐藏时「融入搜索栏」会自动回退到右下悬浮，选择「隐藏关闭」时仍保留 `Ctrl + ,` 作为安全逃生快捷键，防止用户被锁死在设置外。
4. **整体视觉美学升级与高性能可开关非线性动画**：
   - 将 `.stage` 升级为全屏通透画布，移除底部沉重通栏，改为悬浮胶囊式 HUD（`.hint` 与 `.edge__btn`）；新增 `appearance.surfaceStyle`（磨砂玻璃 / 纯净实底 / 极简描边）、2 套大气壁纸预设（`mist` 岚、`sage` 苍苔）与 2 款线路色（`teal` 青瓷、`slate` 墨石）。
   - 在 `code/frontend/styles/tokens.css`、`overlays.css`、`motion.css` 与 `utils.js` 中接入解析求值的阻尼谐振子 `linear()` 弹簧曲线（配 `cubic-bezier()` 回退与 `@supports` 门控），并严格将 `opacity` 保留为单调 `ease-out` 以避免过冲闪烁；全部动画仅驱动合成器属性（`translate` / `scale` / `rotate` / `opacity`），静态磨砂仅用于少数固定面板以维持流畅帧率。
   - 新增「丝滑非线性动画」独立开关（`appearance.springMotion`，映射为 `html[data-spring="on|off"]`），可一键在物理弹簧曲线 + 交错入场（`sibling-index()` 配 JS 回退）与标准轻快过渡之间无刷新切换，并与 `prefers-reduced-motion` 及「减少动画」完全联动。

## 目前的状态

已完成。全部 11 个 JS 模块通过 `node --check` 语法检查；在无头 Chromium（HTTP 与 `file://` 双协议）中通过功能断言、Bug 1 加载/失败态断言、自定义选项与兼容迁移断言以及 5 张多主题/多状态截图人工视觉核验，0 控制台报错、0 未捕获异常。

## 改动文件

- `code/frontend/index.html`：首屏防闪烁脚本同步 `data-spring` / `data-surface`；搜索栏内集成 `#search-settings-btn` 与 `#engine-sep` 分隔线
- `code/frontend/styles/tokens.css`：新增阻尼谐振子 `linear()` 弹簧令牌与回退、`data-spring="off"` 切换、3 种界面材质变量、新增青瓷/墨石线路色与真实图标底板令牌
- `code/frontend/styles/stage.css`：优化多层大气壁纸与新增预设；升级搜索栏（含引擎精简/关闭态、融入设置按钮）、全屏画布与悬浮 HUD；重构 `.avatar` 互斥层与 3 种本地徽章样式
- `code/frontend/styles/overlays.css`：为浮层、抽屉、菜单、开关、分段滑块与通知接入可开关非线性弹簧曲线（保持 `opacity` 单调过渡）与玻璃/描边细节
- `code/frontend/styles/motion.css`：重构合成器动效层，新增 `sibling-index()` 交错入场与回退、搜索建议弹层与设置图标悬停微旋，并严格尊重 `data-spring` 与 `prefers-reduced-motion`
- `code/frontend/js/utils.js`：新增弹簧曲线与特性检测常量、FNV-1a 哈希、语义/几何微标与暗纹生成器、`shortCodeOf` 缩略码工具
- `code/frontend/js/constants.js`：补充 `mist` / `sage` 壁纸预设与 `teal` / `slate` 线路色
- `code/frontend/js/pure-core.js`：扩展配置模型与清洗校验（`springMotion`、`surfaceStyle`、`settingsEntry`、`engineDisplay`、`showGo`、`fallbackStyle`）并兼容迁移旧版 `showEngine: false`
- `code/frontend/js/store-media.js`：`applyTheme()` 同步 `data-spring` 与 `data-surface`
- `code/frontend/js/search.js`：`renderSearchChrome()` 驱动搜索引擎完整/精简/关闭、设置入口融入/悬浮/隐藏及安全回退、提交按钮显隐
- `code/frontend/js/shortcuts.js`：重写 `avatar()` 修复 Bug 1 并渲染新徽章样式；为 FLIP 与快捷方式浮层接入可开关弹簧缓动与交错索引回退
- `code/frontend/js/menus-dialogs.js`：优化引擎列表图标类名、`focusInGrid` 焦点回退与编辑器图标选项文案
- `code/frontend/js/settings-controls.js`：同步引擎列表图标类名
- `code/frontend/js/settings-sections.js`：在「搜索」「快捷方式」「外观与时钟」中新增对应自定义项与「丝滑非线性动画」独立开关
- `code/frontend/js/app.js`：绑定 `#search-settings-btn`、为隐藏设置入口保留 `Ctrl + ,` 安全逃生键、返回根级时触发交错渲染

## 验证记录

- `node --check code/frontend/js/*.js`：全部 11 个 JS 文件通过，0 语法错误
- 无头 Chromium（CDP 自动化脚本）测试 `http://127.0.0.1:<port>/index.html`：
  - 默认初始化：`ready=true`、`spring=on`、`surface=glass`、`--motion-ease` 命中 `linear(...)`、`#search-settings-btn` 可见、`#edge-settings` 隐藏
  - Bug 1 回归：加载透明 SVG 图标后 `iconState=loaded`、`.avatar__fallback` 为 `display: none`、`<img>` 为 `opacity: 1` 且无裸文本节点；404 坏图自动移除 `<img>` 并回退为 `emblem`
  - 自定义与迁移：`showEngine: false` 旧配置正确迁移为 `engineDisplay=off`；侧边引擎关闭后 `gh react` 前缀路由仍指向 GitHub；设置入口切换 `corner` / `hidden` 符合预期且隐藏态下 `Ctrl + ,` 仍可打开设置；关闭 `springMotion` 后 `--motion-ease` 即时切回 `cubic-bezier(.22,1,.36,1)`
  - 5 张高分屏截图（浅色默认、浅色徽章浮层、深色时钟常驻导航、设置抽屉实时预览、深色铭牌样式）人工视觉核验通过
- 无头 Chromium 测试 `file:///E:/AAZ-StudyProfileslib/BrowserBegainer/code/frontend/index.html`：`ready=true`、快捷方式浮层正常打开（8 项），`ERRORS=[]`
- `git status --short --branch` 与 `git diff --check`：无空白异常、无敏感信息或临时文件混入仓库

## 备注与后续事项

- 本次未修改或回退工作区此前已存在的其他文件变更状态（如历史日志删除状态与 `.taste-skill/`）。
- 后续若接入浏览器扩展环境，可在此基础上进一步接入浏览器内置 favicon 缓存服务（`chrome://favicon2` / `_favicon`）替代纯网页版的 `/favicon.ico` 探测。
