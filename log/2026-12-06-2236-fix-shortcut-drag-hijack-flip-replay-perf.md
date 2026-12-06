# 修复快捷方式拖拽难以选中、自由模式松手重播动画并优化拖拽性能

- 日期：2026-12-06 22:36（UTC+8）
- 执行人：Gemini 4 Neon High（拖拽交互、DOM 构造器修复与 CSS 动画性能优化）× GPT-6.1 Sol High（E2E 回归断言与问题复核）
- 状态：已完成

## 解决了什么问题

用户截图反馈了快捷方式移动中的三类体验缺陷：

1. **拖拽难以选中且出现浏览器原生拖拽残影**：拖动快捷方式时，Chrome 弹出灰色网址拖拽提示框或半透明图标残影，劫持指针并触发 `pointercancel`，导致自定义拖拽中断。
2. **自由放置松手后强制重播一遍「拖过去」的动画**：在「自由放置」模式下拖动图标松手后，图标会瞬间闪回起点再从头飞到落点。
3. **拖拽流畅度与网格线对齐**：`pointermove` 在每次原生指针事件中同步遍历 DOM 并触发多次样式写入，且每次 `commit()` 都全量重建 `applyI18n()` 静态节点；同时网格参考线未与 CSS Grid 间距完全对齐。

## 是怎么解决的

1. **彻底屏蔽浏览器原生链接/图片拖拽（并修复 `h()` 的 `draggable` 隐式转真 bug）**：
   - 在 `code/frontend/js/shortcuts.js` 中为 `.tile`、`<a class="tile__main">`、`<img class="avatar__img">` 与 `.tile__more` 显式设置 `draggable: 'false'`，并在网格容器绑定 `dragstart` 监听调用 `e.preventDefault()`。
   - E2E 回归测试暴露了 `code/frontend/js/utils.js` 中 `h()` 的隐蔽缺陷：`'draggable' in el` 为真时执行 `el.draggable = 'false'` 会将非空字符串强转为布尔 `true`！在 `h()` 中改为针对 `draggable` 显式处理并同步设置 `el.draggable` 布尔值与 `setAttribute('draggable', 'true'|'false')`。
   - 在 `code/frontend/styles/stage.css` 中为 `.tile` / `.tile__main` / `.avatar__img` 增加 `user-select: none`、`-webkit-user-drag: none`、`touch-action: none` 与 `pointer-events: none`（图标图片），并将拖拽触发阈值调优为 `5px`，改为在 `st.tile` 上捕获指针。
2. **消除自由放置重播动画与网格起点回弹**：
   - 在 `code/frontend/js/shortcuts.js` 的 `endDrag()` 中，在清除 `style.translate` **之前**记录松手瞬间的真实视觉坐标 `droppedRect = st.tile.getBoundingClientRect()`（并在 `pointerup` 时先同步最后一帧位移），传给 `before.set(st.id, droppedRect)` 而非拖拽起点 `st.slot`。
   - `free-pos` 模式下图标松手即已停在准确目标点，直接跳过 `playFlip`，实现 0 重播即时落位；`grid` / `auto` 模式仅播放从松手位置到精确吸附格子的极短微调及被交换兄弟项的 FLIP 过渡。
3. **拖拽流畅度与网格逐格对齐优化**：
   - `attachGridDnD` 改为 `requestAnimationFrame` 合并渲染 + 目标键 `lastKey` 脏检查，拖动时仅驱动合成层 `translate` / `scale`（`will-change: transform`）并抑制其他磁贴悬停抬升与更多按钮闪烁。
   - `code/frontend/js/app.js` 的 `applyI18n()` 增加 `lastI18nLocale` 缓存，避免每次拖拽提交都重建静态 DOM 节点。
   - `.grid--grid` 改为 `gap: 0; padding: 0;` 并将内边距移入 `.tile`，使网格参考线 `background-size: calc(100% / var(--cols)) var(--cell-h)` 与每个格子像素级精准对齐。
4. **补充 E2E 回归测试（GPT-6.1 Sol High）**：
   - 在 `code/tests/e2e.mjs` 第 9 组新增 12 条回归断言（总计 13 组 133 条），覆盖原生 `draggable === false`、`dragstart` 取消、自由放置松手 `getAnimations().length === 0`、偏心抓取网格拖拽 FLIP 首帧与 `droppedRect` 差值一致，以及像素级网格单元几何校验。

## 目前的状态

已完成。全量检查（18 脚本 + MV3/CSP）、57/57 单元测试、13 组 133 条真实 Chrome CDP E2E 断言与 MV3 扩展打包全部通过，0 控制台报错、0 未捕获异常。

## 改动文件

- `code/frontend/js/utils.js`：修复 `h()` 中 `draggable` 布尔属性与 HTML 属性同步逻辑
- `code/frontend/js/shortcuts.js`：屏蔽原生拖拽、改为 rAF 合并与脏检查、修正 `droppedRect` 坐标采集并在自由模式跳过 FLIP 重播
- `code/frontend/js/app.js`：`applyI18n()` 增加语言变化缓存避免重复重建 DOM
- `code/frontend/styles/stage.css`：禁止拖拽选区与原生图片拖拽、优化拖拽合成层样式并实现网格参考线逐格像素对齐
- `code/tests/e2e.mjs`：更新网格几何坐标并新增原生拖拽拦截、自由模式零重播动画与 `droppedRect` FLIP 校验共 12 条新回归断言

## 验证记录

- `cd code && npm test`：通过（退出码 0；18 个脚本及 MV3/CSP 通过；单元测试 **57/57**，152.69 ms；E2E **13 组、133 条断言**全过，5895.2 ms；冷启动 113.3 ms，0 外部请求、0 报错）
- `cd code && npm run build`：通过（首屏 JS gzip **89.30 KiB** ≤ 100 KiB 预算，CSS **19.82 KiB**；已更新 `code/dist/extension` 与 `code/dist/browser-startpage-mv3.zip`）
- `git diff --check`：通过，无空白异常

## 备注与后续事项

- 无。
