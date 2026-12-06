# 重构搜索引擎视觉标识与设置工作台整体美学

- 日期：2026-12-05 21:56（UTC+8）
- 执行人：Antigravity Agent
- 状态：已完成

## 解决了什么问题

用户截图标注了两处明显观感不佳的界面区域并要求基于 `design-taste-frontend` 整体重构优化：

1. **搜索栏左侧搜索引擎切换器**：原 `[必] 必应 ⌄` 采用灰底圆角方块包裹纯文字单字，廉价且与右侧文字重复；同时首屏自动聚焦时触发深棕色粗边框（`#8a5200`），视觉显得浑浊沉重。
2. **设置 → 搜索中的搜索引擎列表**：每行重复出现灰底文字方块（`必` / `G` / `百` / `Gh` / `B`），标签（`默认` / 前缀）横向无对齐、缺少域名信息与分组边界；下方 `+ 添加搜索引擎` 按钮孤立松散；打开设置抽屉时侧栏激活项还出现生硬的棕色聚焦粗框。
3. **整体工作台视觉噪声**：分段控制器使用满宽高亮色块在垂直方向大量堆叠，底栏提示条偏左不对称且亮橙色预设胶囊抢镜，深色主题底座偏蓝灰不够纯净。

## 是怎么解决的

依据 `design-taste-frontend` 的 App Screen 规范（无彩色克制工作台、去重复灰底图标方块、分组发丝面板、表格/列表列对齐、降低装饰色噪声）完成重构：

1. **专属矢量引擎标识（彻底移除灰底文字方块）**：
   - 在 `code/frontend/js/utils.js` 新增 `ENGINE_BRAND_SVGS` 与 `engineMark()`，为必应、Google、百度、GitHub、B站绘制无外框高清内联 SVG 品牌微标（深浅色分别校准 `--brand-bing` / `--brand-baidu` / `--brand-bili`），自定义引擎自动匹配语义/几何矢量图形。
   - 统一替换搜索栏（`search.js`）、引擎下拉浮层（`menus-dialogs.js`）与设置引擎列表（`settings-controls.js`）三处呈现。
2. **重构搜索引擎管理面板**：
   - 在 `settings-controls.js`、`settings-sections.js` 与 `overlays.css` 中将列表重构为带发丝分割线的四列对齐分组卡片（`.panel` + `.engine-list`）：无框品牌微标 + 名称/域名双行信息 + 垂直精准对齐的前缀键帽（`.keycap`） + 悬停一键「设为默认」与描边「编辑」按钮；底部融合为统一浅底动作条（`.panel__foot`），右侧放置 `+ 添加引擎`。
   - 将亮橙色 `默认` 块替换为柔和低饱和徽章（`.tag--default`）。
3. **重构设置工作台与首页细节**：
   - 在 `tokens.css` 与 `overlays.css` 中采用中性灰白/纯黑曜石分层（`--drawer-rail` / `--drawer-canvas` / `--surface`），将所有设置分组统一收纳进 1px 发丝边框卡片（`.panel`）；分段控制器（`.seg`）改为中性凹槽 + 抬升滑块，显著降低设置抽屉彩色噪声；打开设置时将程序焦点移至 `#pane`（`outline: none`），消除侧栏激活项突兀的聚焦粗框。
   - 弱化搜索栏常态聚焦边框为细腻阴影与轻描边，仅在键盘 `:focus-visible` 时显示柔和强调光晕。
   - 将底部提示条（`.hint`）居中悬浮并精简文案，选中布局预设改用克制反色黑胶囊，移动端 390px 自适应两端排布。

## 目前的状态

已完成。全部 11 个 JS 模块语法校验通过；无头 Chromium（HTTP 与 `file://` 双协议）自动化断言与多主题多视口截图核验全部通过，0 控制台报错、0 未捕获异常；`design-taste-frontend` 的 `unused-canvas` 警告已消除。

## 改动文件

- `code/frontend/index.html`：清空 `#engine-glyph` 静态文本占位，重构底部 `.edge` 居中提示条与右下角容器 `.edge__corner`
- `code/frontend/js/utils.js`：新增 `ENGINE_BRAND_SVGS`、`engineBrandKey()`、`engineMark()`
- `code/frontend/js/search.js`：搜索栏引擎按钮改用 `engineMark(eng, 18)` 渲染
- `code/frontend/js/menus-dialogs.js`：引擎下拉浮层改用 `engineMark()` 与右对齐键帽/徽章布局；更新引擎编辑关闭后焦点恢复选择器为 `.engine-row`
- `code/frontend/js/settings-controls.js`：`group()` 统一输出 `.panel` 分组卡片；重写 `renderEngineList()` 为四列对齐结构并支持一键「设为默认」
- `code/frontend/js/settings-sections.js`：重构「搜索」分组为统一面板 + `.panel__foot`；优化 `openSettings()` 初始焦点避免触发侧栏聚焦粗框
- `code/frontend/styles/tokens.css`：校准无彩色浅色/纯黑曜石深色令牌、品牌微标深浅色变量、柔和徽章与 `<kbd>` 样式
- `code/frontend/styles/stage.css`：优化搜索栏边框与无灰框 `.engine` 排版；重构底部居中悬浮 HUD 与克制胶囊
- `code/frontend/styles/overlays.css`：重构设置抽屉侧栏/画布层级、分组卡片 `.panel`、四列对齐 `.engine-row`、中性精致 `.seg` 分段控件与 `.menu` 样式
- `code/frontend/styles/motion.css`：同步窄屏下 `.hint__sep`、`.edge`、`.panel__foot` 与 `.engine-row` 响应式规则

## 验证记录

- `node --check code/frontend/js/*.js`：11 个 JS 模块全部通过，0 错误
- 无头 Chromium（CDP 回归脚本）验证 `http://127.0.0.1` 与 `file://`：
  - 品牌微标校验：`#engine-list`、`#engine-rows`、`#engine-glyph` 均已全部替换为内联 SVG 品牌图形（`greyBoxes=0`、`marks=5`）
  - Bug 1 图标互斥、侧边引擎关闭/精简、设置入口融入/悬浮/隐藏（`Ctrl + ,` 兜底）、非线性弹簧动效开关、旧配置迁移全部通过，`ERRORS=[]`
- 视觉人工核验 6 张高分屏截图（对应用户截图的浅色搜索设置页、深色搜索设置页、引擎下拉菜单、浅色首屏、外观设置页、390px 移动端）：两处红圈区域及整页排版、对齐、深浅色对比度均核验通过
- `design-taste-frontend` `inspect.mjs --app` 对比验证：`unused-canvas` 警告已消除（注：零外部请求约束不允许加载外链 Geist 字体，极简起始页壁纸预设与无可见 `<h1>` 属产品形态既定设计，已核验说明）
- `git status --short --branch` 与 `git diff --check`：工作区整洁，无空白错误或临时检查目录残留

## 备注与后续事项

- 已清理 `.taste-skill/before` 与 `.taste-skill/after` 临时检查输出，仅保留原有的 `.taste-skill/direction.json`。
