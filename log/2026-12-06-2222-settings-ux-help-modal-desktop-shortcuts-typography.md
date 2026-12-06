# 升级设置页导航与文案、新增 ? 教程弹窗、类 Windows 快捷方式自定义移动与文字样式

- 日期：2026-12-06 22:22（UTC+8）
- 执行人：Gemini 4 Neon High（前端 UI / 交互 / 现代化导航 / 文案精简 / ? 教程弹窗）× GPT-6.1 Sol High（核心定位与色彩纯函数 / 单元与 E2E 测试）
- 状态：已完成

## 解决了什么问题

1. **设置页导航与视觉层级不够现代直观**：原设置左侧栏为平铺列表，缺少分组结构、实时状态徽章与分区副标题；部分选项说明偏开发术语或存在废话，且「设置入口位置」在两个分组重复出现。
2. **缺少按需展开的教程指引**：批量导入 JSON、桌面式快捷方式移动、搜索前缀直达与手势防锁死等高频功能此前以大段静态说明堆在页面中，既干扰视觉又不够直白，需要改为精简文案 + 点击 `?` 打开分步教程弹窗。
3. **快捷方式移动能力较单一**：此前仅支持紧凑自动排列重排，无法像 Windows 桌面图标那样在网格中留白分区对齐，或关闭网格自由摆放在任意位置，也缺少一键整理对齐。
4. **快捷方式名称在复杂壁纸上可读性可定制不足**：用户需要自定义快捷方式字体颜色（含 RGB 数值与纯白/纯黑快捷按钮）、黑体加粗、文字描边与阴影，并在设置中实时看到浅/深壁纸上的效果。

## 是怎么解决的

结合 `$modern-web-guidance`（`content-first-noise-reduction`、`natural-interactions`、`light-dismiss-a-dialog`、`color`）规范协同落地：

1. **核心桌面定位与色彩算法（GPT-6.1 Sol High）**：
   - 在 `code/frontend/js/pure-core.js` 中扩展 `shortcuts` 配置与清洗逻辑：`placement`（`auto` / `grid` / `free`）、`showGrid`、`labelColorMode`（`auto` / `custom`）、`labelColor`（`#rrggbb`）、`labelBold`、`labelStroke`（`none` / `auto` / `dark` / `light`）、`labelShadow`，以及根级项可选坐标 `pos`（文件夹子项与 `exportShortcuts` 均不输出 `pos`，保持 `shortcuts v1` 严格兼容）。
   - 新增并导出纯函数：`hexToRgb`、`rgbToHex`、`contrastStrokeForHex`、`resolveGridPositions`、`placeItemInGrid`（支持空位落点与占格交换）、`resolveFreePositions`、`placeItemFree`（0.06–0.94 响应式归一化坐标）、`tidyPositions`。
2. **现代化分组设置导航与精简文案（Gemini 4 Neon High）**：
   - 在 `code/frontend/js/settings-sections.js`、`settings-controls.js`、`styles/overlays.css` 与 `styles/motion.css` 中将侧栏重构为「外观与布局 / 核心功能 / 数据管理」三组导航，配备强调色激活竖条、实时数量/告警徽章与分区标题栏（`.pane__head` + `.pane__sub`），窄屏端保持可原生滑动吸附的横向标签栏；移除重复设置项。
   - 重写 `code/frontend/js/locales.js`（`zh-CN` / `zh-TW` / `en`）全部文案，删除技术术语与冗余提示，改写为面向日常使用者的直白短句，并在「数据」页采用简洁统计胶囊（`.stat-strip`）。
3. **点击 `?` 打开分步教程弹窗（Gemini 4 Neon High）**：
   - 在 `code/frontend/index.html`、`options.html`、`menus-dialogs.js` 与 `overlays.css` 中新增 `<dialog id="help-dialog" closedby="any">` 模态教程弹窗（附 `!('closedBy' in HTMLDialogElement.prototype)` 外部点击回退、可见关闭按钮与 Esc 仅关闭顶层弹窗）。
   - 在「批量导入 / 导出快捷方式」「排列与移动」「搜索引擎」「手势触发方式」四处按需放置 `.help-btn`（`?`），其中 JSON 导入教程内置 3 步指引、示例片段、隐私提醒以及「复制 AI 转换提示词」「复制示例」快捷按钮。
4. **类 Windows 桌面快捷方式移动与文字样式实时预览（Gemini 4 Neon High）**：
   - 在 `code/frontend/js/shortcuts.js` 与 `stage.css` 中接入三种排列模式：`自动排列`（紧凑流式重排）、`网格对齐`（支持自由留白分区、淡色网格参考线开关、拖动时虚线落点格预览与占格互换）、`自由放置`（画布内任意相对位置摆放），三种模式均支持拖入文件夹与「一键整理对齐（可撤销）」。
   - 新增「文字样式与可读性」卡片：顶部提供浅色/深色双底板实时预览卡（`#label-preview`），提供「跟随主题 / 纯白 / 纯黑」快捷按钮、原生取色器与 R/G/B 数值输入框、黑体加粗开关、文字描边（使用 `paint-order: stroke fill` 与 `-webkit-text-stroke` 避免吃字，支持无/自动反色/黑/白）及文字阴影。
5. **扩充单元与 E2E 自动化测试（GPT-6.1 Sol High + 稳定性修补）**：
   - 扩充 `code/tests/unit.test.mjs` 至 57 项、`code/tests/e2e.mjs` 至 13 组 121 条真实 Chrome CDP 断言；修复 E2E 第 8 组中设置抽屉滑入动画期间直接真实鼠标点击造成的偶发竞态，并连续两轮全量复测验证零波动。

## 目前的状态

已完成。全部 18 个脚本语法与 MV3/CSP 检查、57/57 单元测试、两轮连续 13 组 121 条真实无头 Chrome CDP E2E 断言、MV3 扩展构建与 ZIP 打包及首屏 gzip 体积预算（88.60 KiB ≤ 100 KiB）全部通过。

## 改动文件

- `code/frontend/js/pure-core.js`：新增桌面排列与文字样式配置清洗、`pos` 校验与 8 个定位/RGB 色彩纯函数
- `code/frontend/js/locales.js`：重构三语用户向精简文案，新增 `HELP_TOPICS` 与 `getHelpTopic()`
- `code/frontend/js/utils.js`：新增 `help` 与 `align` 矢量图标
- `code/frontend/index.html`、`code/frontend/options.html`：新增 `#help-dialog` 教程模态框结构
- `code/frontend/js/menus-dialogs.js`：新增 `helpBtn()` 与 `openHelp()` 教程弹窗渲染与动作逻辑
- `code/frontend/js/shortcuts.js`：接入 `applyShortcutTypography()` 与 `auto / grid / free` 桌面级渲染及拖拽交互
- `code/frontend/js/settings-controls.js`：新增 `groupWithHelp()`、`syncLabelTypographyUI()`、`syncNavBadges()` 与数据统计胶囊同步
- `code/frontend/js/settings-sections.js`：重构分组导航、分区标题栏、排列与文字样式面板（含双底色预览与 RGB/黑白选色）及 4 处 `?` 教程入口
- `code/frontend/js/app.js`：绑定 `#help-close` 图标与统一关闭逻辑
- `code/frontend/styles/stage.css`、`overlays.css`、`motion.css`：新增桌面网格/自由画布样式、文字描边/黑体变量、现代化分组导航、教程弹窗、RGB 选色与双底色预览样式
- `code/tests/unit.test.mjs`、`code/tests/e2e.mjs`：新增 14 项单元测试与 4 组 57 条新 E2E 断言，补齐抽屉滑入动画等待消除竞态

## 验证记录

- `cd code && npm run check`：通过（18 个经典脚本、MV3 清单与 HTML CSP 检查通过）
- `cd code && npm run test:unit`：通过（**57/57**，耗时 151.64 ms）
- `cd code && npm run test:e2e`（连续执行两轮）：均通过（Chrome 158 / Node v24.14.1；每轮 **13 组、121 条断言**全过，单次冷启动可交互 95.8–96.4 ms，20 个本地请求、0 外部请求、0 控制台错误、0 未捕获异常）
- `cd code && npm run build`：通过（生成 `code/dist/extension` 与 `code/dist/browser-startpage-mv3.zip` 共 27 文件；首屏 JS gzip **88.60 KiB** ≤ 100 KiB 预算，CSS gzip **19.70 KiB**）
- `git diff --check`：无空白异常

## 备注与后续事项

- 无。如需继续精简首屏体积，后续可将 `HELP_TOPICS` 或非中文语言包改为按需懒加载。
