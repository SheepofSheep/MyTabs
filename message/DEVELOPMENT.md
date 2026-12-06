# 浏览器起始页 · 二次开发与架构指南（DEVELOPMENT）

> 版本 v0.1 · 设计约定，尚非已实现的 API。配合 `PRD.md` 使用。  
> 适用对象：项目维护者、Fork 用户、贡献者，以及 Codex / Claude Code 等外部编程 Agent。

## 1. 工程原则

本项目提供一个完整可用的起始页，而非必须安装 AI 或插件才能使用的空壳。扩展能力主要来自源码模块化、类型契约、设计令牌和清晰文档；不构建动态插件平台，不允许运行用户导入的任意 JS，不引入 Agent Runtime。

优先级：正确性与数据安全 > 日常体验 > 性能 > 扩展便利 > 新功能数量。新增功能独立、可关闭、默认不执行网络请求、不扩散权限、不破坏既有配置。

## 2. 建议技术选型

| 模块 | 方案 | 约束 |
| --- | --- | --- |
| 语言 | TypeScript（strict） | 禁止无边界 any |
| 扩展 | WXT + Manifest V3 | Chrome/Edge 首发；浏览器能力经适配层 |
| UI | Preact | 轻量；不引入大型 UI 组件库 |
| 样式 | 原生 CSS / CSS Modules + CSS Variables | 统一设计令牌，无需 Tailwind |
| 状态 | Preact Signals 或少量原生状态 | 不叠加多个状态库 |
| 配置校验 | Valibot 或轻量手写校验 | JSON Schema 为对外契约，避免重复重量级校验器 |
| 存储 | chrome.storage.local + IndexedDB | 配置与资源分离，异步访问 |
| 布局/拖拽 | CSS Grid/Flex、Pointer Events；必要时小型拖拽库 | 不默认加载可视化编辑器框架；实现可访问性 |
| 测试 | Vitest + Playwright | 构建扩展后真实 Chromium 集成测试 |
| AI/API | 原生 fetch、可选适配器 | 默认不安装 AI SDK，无后端 |

依赖选择基于轻量化原则，并未实测版本兼容性；初始化时核对官方文档、锁定依赖版本并记录性能基线。禁止为了未来可能的需求提前引入重量级依赖。

## 3. 项目结构（建议）

```text
startpage/
├── entrypoints/
│   ├── newtab/                 # 新标签页入口、基础渲染
│   ├── options/                # 独立设置入口
│   └── background.ts           # 必要的浏览器 API / 事件；保持轻量
├── src/
│   ├── core/                   # 类型契约、生命周期、动作/组件注册
│   ├── features/
│   │   ├── wallpaper/
│   │   ├── search/
│   │   ├── shortcuts/          # 快捷方式、文件夹、favicon、迁移 UI
│   │   ├── layout/
│   │   ├── interactions/
│   │   ├── theme/
│   │   └── clock/
│   ├── components/             # 无业务的可复用 UI
│   ├── providers/              # 搜索、图标、数据源接口与实现
│   ├── platform/               # Chrome/Edge/Web 平台适配器
│   ├── storage/                # 持久化、资源、迁移、备份
│   ├── config/                 # 默认值、schema、配置装配
│   ├── styles/                 # 设计令牌、基础样式
│   └── locales/                # zh-CN / zh-TW / en
├── schemas/                    # 对外 JSON Schema
│   └── shortcuts.schema.json
├── examples/                   # 最小扩展示例、导入示例
│   └── shortcuts.example.json
├── tests/                      # unit / integration / e2e
├── docs/
│   ├── PRD.md
│   └── DEVELOPMENT.md
├── AGENTS.md                    # 外部编程 Agent 指南（可从第13节提取）
├── README.md
├── wxt.config.ts
├── package.json
└── LICENSE
```

文件位置为拟定结构，WXT 的入口名称与生成清单须按实际版本验证。`core` 不导入具体 `features`；入口/组合层负责注册模块。业务模块通过明确的 service / action 接口调用，不直接读写其他模块的私有 store。普通 Web 预览使用 mock 或能力降级适配器，不伪造浏览器能力。

## 4. 配置模型和扩展契约

配置与 UI 实现分离，所有持久化数据仅存放可序列化值；函数、组件引用、AbortSignal、运行时状态不写入 JSON。

```ts
export type OpenMode = 'current' | 'new' | 'background';
export type ShortcutVisibility = 'hidden' | 'always';
export interface Shortcut {
  id: string;
  type: 'shortcut';
  title: string;
  url: string;
  icon?: { kind: 'auto' | 'asset' | 'remote'; ref?: string };
  openMode?: OpenMode;
}
export interface ShortcutFolder {
  id: string;
  type: 'folder';
  title: string;
  items: Shortcut[]; // v1 一级收纳
}
export type ShortcutItem = Shortcut | ShortcutFolder;
export interface SearchEngineConfig {
  id: string;
  name: string;
  prefix: string | null;
  searchUrl: string;
  enabled: boolean;
  openMode: OpenMode;
  icon?: string;
}
export interface ActionBinding {
  actionId: string;
  params?: Record<string, unknown>;
}
export type Binding = ActionBinding | null; // 明确的“不绑定”
```

示意的 WorkspaceConfig 应分区：`wallpaper`、`appearance`、`clock`、`layout`、`shortcuts`、`search`、`interactions`、`extensions`，含整数 `schemaVersion` 与配置 revision。配置默认值与实际用户设置分离；缺失字段在迁移后补默认值，**显式 null 绝不视为缺失**。用户资源通过稳定 asset ID 引用，不持久化临时 Blob URL。

布局字段建议采用锚点 + 相对坐标 + 尺寸约束（min/max），不要只保存屏幕绝对像素；拖拽中使用临时 UI 状态，结束后持久化。文件夹与快捷方式内部 ID 采用 `crypto.randomUUID()` 或等价唯一 ID。

## 5. 模块注册与二次开发

### 5.1 组件扩展

```ts
import type { ComponentType } from 'preact';

export interface WidgetDefinition<C> {
  id: string;
  version: number;
  defaultConfig: C;
  validate: (value: unknown) => C;
  load: () => Promise<{ default: ComponentType<{ config: C }> }>;
}
```

示例：新增 `features/countdown/`，实现配置、校验、UI、样式、测试，最后通过组合层显式注册。保持模块独立，默认关闭，启用才加载。组件需要数据/浏览器能力时通过受控 service，不自行读取其他模块的存储或全局注入脚本。

不需要支持远程 JS 热安装；开发者修改源码并重新构建。导入 JSON 不会自动安装或执行未知模块。未知组件配置可以保留并提示不可用，不影响基础页面。

### 5.2 动作和交互扩展

```ts
export interface ActionContext {
  signal: AbortSignal;
  source: 'mouse' | 'keyboard' | 'ui';
}
export interface ActionDefinition<P> {
  id: string;
  validate: (params: unknown) => P;
  run: (params: P, ctx: ActionContext) => void | Promise<void>;
}
```

内置动作示例：`shortcuts.toggle`、`shortcuts.open`、`settings.open`、`search.focus`、`wallpaper.next`、`theme.toggle`。绑定只保存动作 ID 和 JSON 参数；空白为 null。处理顺序：判定作用域 → 查找绑定 → 参数校验/冲突检查 → 仅实际接管时 `preventDefault()` → 执行动作。异步动作需处理错误与取消。未知动作不执行、不拦截原生事件，设置页显示待修复绑定。

单击/双击冲突采用明确的互斥策略（仅双击绑定存在时延迟单击判定），避免每个页面监听全局高频鼠标事件。设置入口独立于动作映射，不可因清空绑定而消失。

## 6. 搜索路由与 Provider

### 6.1 轻量搜索路由

输入先 trim；识别明确的 HTTP(S) URL / 合法裸域名，再匹配已启用的前缀+空白+非空搜索词；未匹配使用手动选择的引擎或默认引擎。裸域名识别使用明确规则，不将普通关键词一律当 URL；有显式前缀的多词输入按前缀处理。空白输入不发起搜索。

构造搜索 URL 时校验模板恰当包含 `{query}`、协议为 HTTP(S)、主机固定（占位符不得改变协议、主机或凭据），将关键词用 `encodeURIComponent` 编码。替换后再次验证 URL，不开放 `javascript:` 等协议。打开方式通过 `platform/navigation`，Web 预览无法保证后台新标签页行为，须降级提示。

### 6.2 统一搜索 Provider（拟定接口）

```ts
export interface SearchResult {
  id: string;
  title: string;
  url: string;
  description?: string;
  iconUrl?: string;
}
export interface SearchContext { signal: AbortSignal; }
export type SearchProvider =
  | { id: string; mode: 'redirect'; buildUrl(query: string): string }
  | { id: string; mode: 'local' | 'api';
      search(query: string, ctx: SearchContext): Promise<SearchResult[]> };
```

首版内置 `redirect`、`local`；`api` 为可选源码扩展。示例 GitHub URL `https://api.github.com/search/repositories?q=...`，需要处理速率限制、权限、超时、取消、错误、输入编码及结果规范化。调用第三方 API 可能需要可选 host permissions；不得假定能通过浏览器扩展绕过网站风控。B站等非公开搜索接口不作为内置依赖。网络建议仅在用户启用时发送，防抖、取消旧请求，禁止渲染返回内容为未清洗 HTML。

### 6.3 自定义数据/API 与 AI 接入

```ts
export interface DataProvider<Q, R> {
  id: string;
  query(input: Q, context: { signal: AbortSignal }): Promise<R>;
}
```

二次开发者可以为天气、RSS、GitHub 监控、AI 服务等增加 Provider。模型配置（Base URL、Model ID、用户自带 Key）若由社区实现，应独立于基础配置和默认导出；密钥不写日志、不放源码、不注入普通网页。浏览器本地存储不是安全保险库；长期高权限商业密钥建议使用用户自行部署的可信后端。若 API 有跨域/授权限制，明确提示而非绕过。首版只定义通用接口，不实现 AI 调用、聊天历史、工具循环或定时执行引擎。

## 7. Favicon 与壁纸资源

- Chrome MV3 可使用 `favicon` 权限及扩展 `_favicon/` 机制（按浏览器文档验证），优先利用浏览器已有图标。缓存未命中或网站没有图标时走回退，不能承诺全网覆盖。
- 网站直接图标获取涉及跨域及主机权限；若启用，按具体站点申请最小权限，网络失败立即降级。第三方 favicon 服务必须由用户显式开启。
- 使用 IndexedDB 存储资源 Blob 及元数据（类型、尺寸、更新时间、来源），为图标设定容量/过期清理策略；不要把大量 Base64 写进 chrome.storage.local。缓存键可按 URL/来源设计，避免错误覆盖同域不同页面的自定义图标。
- 本地壁纸与用户图标通过 asset ID 引用；Object URL 生命周期需管理，加载完成后按实际组件生命周期释放，避免内存泄漏。资源解码失败不能影响首页。
- 不在导入阶段打开所有网站；确认后限制网络并发（建议 3–4）、超时和取消。未获取授权则使用首字母图标，不强行请求。

## 8. 快捷方式 JSON 迁移实现

### 8.1 外部格式与内部格式分离

公开格式定义在 `shortcuts.schema.json`，参考 `shortcuts.example.json`；导入提示词与用户需求见 PRD 第4节。该 JSON 是跨产品迁移格式，不是完整配置，也不包含内部 ID、布局、交互、API Key、本地资源或运行时代码。字段 `iconUrl` 可选；用户上传的本地图标不会被这个轻量迁移格式带走，完整备份另行支持资源。

```ts
export interface PortableShortcut {
  type: 'shortcut';
  url: string;
  title?: string;
  iconUrl?: string;
}
export interface PortableFolder {
  type: 'folder';
  title: string;
  items: PortableShortcut[];
}
export interface ShortcutsDocumentV1 {
  schemaVersion: 1;
  type: 'shortcuts';
  items: (PortableShortcut | PortableFolder)[];
}
```

建议在设置页提供：导入文件、粘贴 JSON、复制示例、复制 AI 转换提示词、导出快捷方式。示例与 Schema 可在 GitHub 单独下载；避免用户被迫使用 AI。

### 8.2 导入管线

```text
File / Paste
  → 体积限制与 JSON.parse
  → 顶层版本检查
  → 严格结构检查 + 逐项语义校验
  → 生成无副作用的 ImportPlan（预览 / 冲突 / 错误）
  → 用户确认 + revision 检查
  → 事务提交或单键原子保存 + 撤销快照
  → 通知页面更新
  → 按需异步处理图标
```

结构错误使用 JSON Pointer 等精确路径（如 `/items/1/items/0/url`）。拒绝未知字段、脚本字段、非 HTTP(S)、URL 内显式用户名密码、控制字符、无有效主机等；标题去首尾空白，shortcut 缺失/空白标题以域名补足，folder 空白标题报错。URL 长度、文件体积、总数等约束以 PRD 为准，JSON Schema 无法独自表达全局总数，代码补充校验。

使用 `new URL()` 解析合法网址；比较序列化结果，保留路径大小写、查询与 fragment。默认拒绝 `javascript:`、`data:`、`file:`、`chrome:` 等；允许合法内网 HTTP(S) 快捷方式，但后台图标请求不得因此自动访问私有网络。查询中疑似凭据只做风险提示，不能假定检测规则能识别所有敏感链接。严格字段白名单，禁止 `__proto__` 等污染路径，不将未经检查的输入 merge 到系统配置。

合并算法：同目标组内按 URL 查重，跨组重复允许；同名文件夹按去首尾空白后的名称匹配，区分大小写；保留旧项顺序、旧配置并追加新项。导入文件中的重复项按首次出现处理。覆盖模式只替换快捷方式集合。导入前使用最新 revision 重算或提示冲突；确认后一次性提交，避免跨标签页竞态覆盖数据。

建议 API：`parseImport(raw)`、`previewImport(document,current,mode)`、`commitImport(plan,expectedRevision)`、`undoImport(snapshotId)`、`exportShortcuts(state)`。所有校验和预览应尽可能使用纯函数，可独立测试；导入期间不得触发外部请求。出错时返回可定位错误，不显示完整私密 URL 到日志。

## 9. 存储、版本和安全

配置由一个明确的持久化服务管理，避免各组件随意调用 `chrome.storage`。配置可在单个 key 下整体写入；大量数据或严格事务使用 IndexedDB。chrome.storage 不是跨上下文事务数据库；若使用单键写入，必须通过单一写入队列/后台服务串行处理、校验 revision 并处理 Worker 生命周期；需要跨记录原子性时用 IndexedDB 事务。

迁移采用逐版本纯函数（v1→v2），迁移前备份，失败回退；未知更高版本不强行覆盖。页面监听配置变化并更新；高频拖拽只在结束时提交。全量备份可使用资源包或显式嵌入资源，避免遗漏本地壁纸；必须标明不包含密钥及临时缓存。

安全原则：默认最小权限；新增权限必须说明用途；远程内容不作为 HTML/代码直接执行；遵守 MV3 CSP 与商店政策，不使用 eval/new Function 或远程脚本。网络请求校验协议和目标，避免任意数据源请求触达不必要的本地服务。用户自定义 CSS 若后续支持，须限制远程资源与作用域，不能承诺无条件安全。所有日志默认去除敏感信息。

## 10. 设计系统与交互规范

统一 CSS 变量，如 `--color-bg`、`--color-text`、`--color-muted`、`--color-accent`、`--surface-opacity`、`--radius-sm/md/lg`、`--space-*`、`--font-family`。组件读取语义令牌，不硬编码主题颜色；壁纸层、内容层、浮层、模态层、编辑层使用一致 z-index 规范。

默认页面不展示设置大面板、天气、热搜、时钟等非必要元素。设置功能集中在独立页面，首页仅按需加载浮层。中文文案简洁，所有用户可见文本进入 locale 字典；无需要求所有用户安装中文字体。支持键盘、焦点回归、ARIA 标签、减少动画与触屏替代入口。

## 11. 性能与测试

首屏 gzip JS 预算 100 KiB；本地可交互 P95 200ms 为初始目标。不要承诺未测试数字。分别记录冷启动/热启动、测试设备、浏览器版本、数据规模。配置读取与基本 UI 尽早启动；壁纸解码、favicon 网络、设置页、布局编辑器、扩展模块延迟加载。时钟关闭停止计时器；组件卸载取消请求、监听和定时任务。默认没有 AI SDK、网络监控和轮询。

测试范围：

| 层级 | 重点 |
| --- | --- |
| 单元 | URL 编码/协议、前缀冲突、显式 null、默认值迁移、导入解析和去重、布局约束 |
| 集成 | 多标签页配置更新、资源失败回退、导入原子性与撤销、权限拒绝、异步取消 |
| E2E | 新标签页冷启动、右键默认及解绑、搜索、收纳拖拽、主题、JSON 文件与粘贴导入、重启恢复 |
| 安全 | 恶意 URL、未知字段、原型污染、超大文件、凭据泄露、未授权远程访问、未知动作 |
| 性能 | 构建体积、无 AI/无自定义网络请求时的首屏请求数、5000 网址边界与列表虚拟化必要性 |

CI 需运行类型检查、lint、单元测试、构建和关键 E2E；失败不允许标记正式发布。建议 npm scripts：`dev`、`build`、`zip`、`typecheck`、`lint`、`test`、`test:e2e`；具体命令由初始化时的 WXT 工程确认，本文不宣称现已可运行。发布包与源码应可复现构建，并含版本说明、安装/卸载/恢复说明。

## 12. 二次开发操作指南（计划）

1. Fork/clone 仓库，按 README 指定的 Node 与包管理器版本安装锁定依赖，启动开发模式。
2. 修改功能时先读 `PRD.md` 与本指南；从对应 `features/` 入手，而非重写核心。
3. 新增组件、搜索 Provider、动作或数据源时实现接口、默认配置、校验、中文文案、样式及测试，再显式注册。
4. 若需外部 API，按需启用，申请最小权限并提供失败/离线回退；记录接口与许可限制。
5. 运行类型检查与测试，构建扩展，在 Chrome/Edge 扩展管理页加载实际生成目录，测试新标签页。更新前导出已有配置。
6. 修改持久化协议时增加迁移与往返测试，不随意改变公开 JSON 格式；发布说明写明破坏性变化。

示例：新增 GitHub 搜索结果 Provider，仅在用户选中 API 搜索时加载和请求；默认 `gh react` 仍跳转 GitHub 搜索页。新增倒计时时钟组件不应影响默认只显示搜索框的首页。新增 AI 聊天或 Agent 只存在于用户自行维护的 Fork/可选模块，不作为主分支依赖。

## 13. 给外部编程 Agent 的项目约束（可放入 AGENTS.md）

```text
你正在维护一个本地优先、默认极简、高度可定制的开源浏览器起始页。
先阅读 docs/PRD.md 与 docs/DEVELOPMENT.md，理解当前模块边界及已有测试。
只实现当前任务，禁止主动引入 Agent、AI SDK、后端、遥测、账号系统或大型依赖。
基础功能无需网络和 API Key；新增可选功能默认关闭，按需加载。
所有自定义交互支持 null（不绑定）；null 时不能阻止浏览器默认行为。
遵循现有设计令牌、国际化、类型契约与平台适配层；不要绕过存储服务直接写配置。
任何新增组件/Provider/动作须独立、可删除、具备参数校验、错误处理和测试。
不要执行导入的 JSON/HTML/JS；迁移格式遵守 shortcuts.schema.json，导入前预览并可撤销。
不擅自改变公开协议；配置迁移先备份、可恢复。未经用户授权不增加网络请求或权限。
修改后执行类型检查、相关测试、构建和关键场景验证，列出实际结果与未验证项。
如果发现旧逻辑错误，先评估影响，修复当前任务相关问题；不要借机重构无关模块。
```

## 14. 待确认事项

项目名、许可证、品牌视觉、默认搜索引擎、具体依赖版本、商店发布方式、完整备份资源包格式尚未定稿。本文接口是实现起点，不是稳定发布后的 API 承诺。公开快捷方式 v1 格式在正式发布前可调整；发布后应保持兼容或提供明确迁移工具。
