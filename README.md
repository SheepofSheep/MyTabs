<div align="center">
  <img src="logo/start-logo.svg" width="92" height="92" alt="MyTabs Logo" />
  <h1>MyTabs</h1>
  <p>默认干净、本地优先、按需展开的开源浏览器起始页</p>

  <p>
    <img src="https://img.shields.io/badge/Manifest-V3-2563EB?style=flat-square&logo=googlechrome&logoColor=white" alt="Manifest V3" />
    <img src="https://img.shields.io/badge/Browser-Chrome%20%7C%20Edge-0EA5E9?style=flat-square" alt="Chrome & Edge" />
    <img src="https://img.shields.io/badge/Dependencies-0-10B981?style=flat-square" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/Storage-Local--First-F59E0B?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/Network-0%20Default%20Requests-8B5CF6?style=flat-square" alt="Zero Default Requests" />
    <img src="https://img.shields.io/badge/i18n-%E7%AE%80%20%7C%20%E7%B9%81%20%7C%20EN-EC4899?style=flat-square" alt="i18n" />
  </p>

  <p>
    <a href="#快速安装">快速安装</a> ·
    <a href="#主要功能">主要功能</a> ·
    <a href="#常用快捷键">常用快捷键</a> ·
    <a href="#开发与测试">开发与测试</a> ·
    <a href="#二次开发">二次开发</a>
  </p>
</div>

---

打开新标签页时，MyTabs 默认只显示壁纸和一个搜索栏，快捷方式列表从零开始，由你自己决定添加什么、放在哪里。无需账号、无需 API Key，也不需要自建后端，全部数据保存在本机浏览器里。

## 主要功能

| 模块 | 说明 |
| --- | --- |
| **搜索与前缀路由** | 内置必应、Google、百度、GitHub、B站模板，支持自定义引擎和快捷前缀（如输入 `gh react` 搜 GitHub），输入域名或完整链接直接打开，实时匹配本地快捷方式与文件夹。 |
| **桌面式快捷方式** | 初始为空，支持单条添加或 JSON 批量导入，提供一级文件夹收纳。支持**自动排列**、**网格对齐**（可留空位分区、自动吸附与占格交换）和**自由放置**三种移动方式，随时可一键整理对齐。 |
| **图标与文字样式** | 扩展环境下优先读取浏览器内置图标缓存（零外链），也支持上传本地图片、指定图标地址、手动重取和三套本地回退徽章。名称支持纯白、纯黑与自定义 RGB 颜色、黑体加粗、文字描边与阴影，设置页自带浅/深壁纸双底色实时预览。 |
| **壁纸系统** | 支持内置预设、纯色、渐变、本地图片（IndexedDB 持久保存，上限 20 MiB）与网络图片（缓存回退、拒绝远程 SVG），可调填充方式、九宫格对齐锚点、模糊、遮罩与亮度。 |
| **自定义手势与防锁死** | 空白处单击、双击、右键、中键及页面快捷键均可设为「不绑定」，留空后直接恢复浏览器原生行为；即使隐藏设置按钮，仍可通过 `Ctrl + ,` 或扩展工具栏图标打开独立选项页。 |
| **导入、备份与多语言** | 支持 `shortcuts v1` JSON 批量导入（带错误位置、凭据参数提醒、合并/覆盖与撤销）及一键复制 AI 转换提示词；完整备份可选打包本地壁纸与自定义图标；支持简体中文、繁體中文、English 即时切换。 |

## 快速安装

### 方式一：作为 Chrome / Edge 扩展加载（推荐）

需要 Node.js 24+，无需安装任何第三方依赖：

```bash
cd code
npm run build
```

构建完成后，打开 Chrome `chrome://extensions/` 或 Edge `edge://extensions/`：

1. 开启右上角「开发者模式」。
2. 点击「加载已解压的扩展程序」，选择 `code/dist/extension` 目录（或直接加载 `code/frontend`）。
3. 打包产物 `code/dist/mytabs-mv3.zip` 也可用于本地分发。

### 方式二：直接作为网页打开

不安装扩展也能预览全部基础功能（普通网页无法替换 `Ctrl + T` 新标签页，后台标签页会降级为新标签页）：

- 双击打开 `code/frontend/index.html`（支持 `file://`）；或
- 启动静态服务后访问：

```bash
python -m http.server 4173 --directory code/frontend --bind 127.0.0.1
```

首页：`http://127.0.0.1:4173/index.html` ｜ 独立设置页：`http://127.0.0.1:4173/options.html`

## 常用快捷键

所有按键和空白处手势都可以在「设置 → 手势与快捷键」中修改或取消绑定：

| 操作 | 默认行为 |
| --- | --- |
| 空白处右键 | 打开 / 关闭快捷方式面板 |
| `Ctrl + ,` | 打开设置（在搜索栏输入时同样有效） |
| `/` | 聚焦搜索栏 |
| `S` / `T` / `W` | 打开快捷方式 / 切换深浅主题 / 切换壁纸 |
| `Esc` | 关闭当前弹窗或退出布局编辑 |

## 开发与测试

项目采用原生模块化 HTML / CSS / JavaScript，无运行时打包工具。工程检查与测试基于 Node.js 24 内置模块和本地 Chrome / Edge（CDP）：

```bash
cd code
npm run check      # 校验脚本语法、MV3 清单与 HTML 无内联脚本 CSP
npm run test:unit  # 运行路由、校验、桌面网格、RGB 色彩、迁移与备份单元测试
npm run test:e2e   # 在无头 Chrome / Edge 中运行端到端验收测试
npm run perf       # 输出首屏 JS / CSS gzip 体积报告（目标 JS ≤ 100 KiB）
npm test           # 串行执行 check + test:unit + test:e2e
```

## 二次开发

MyTabs 不内置 AI 模型运行时或远程插件市场，通过 `StartpageCore` 保留了四类源码级注册接口（Widget、Action、SearchProvider、DataProvider），可运行的最小示例位于 [code/frontend/examples/](code/frontend/examples/README.md)：

- `countdown-widget.js`：默认关闭的组件扩展示例
- `github-api-search.js`：带超时与取消机制的外部 API 搜索扩展示例

详细需求与架构约定见 [message/PRD.md](message/PRD.md) 与 [message/DEVELOPMENT.md](message/DEVELOPMENT.md)。

## 目录结构

```text
MyTabs/
├─ code/
│  ├─ frontend/        # MV3 扩展源码与 Web 预览入口
│  │  ├─ manifest.json # Manifest V3 清单（仅申请 storage 与 favicon 权限）
│  │  ├─ background.js # 轻量 Service Worker（工具栏图标打开设置）
│  │  ├─ index.html    # 新标签页入口
│  │  ├─ options.html  # 独立扩展选项页
│  │  ├─ styles/       # 设计令牌、舞台、设置工作台与动效样式
│  │  ├─ js/           # 平台适配、纯函数核心、多语言、拖拽与设置模块
│  │  └─ examples/     # 可运行的二次开发示例
│  ├─ backend/         # 本地优先架构说明（首版无需后端）
│  ├─ scripts/         # 扩展构建、图标生成与 ZIP 打包脚本
│  ├─ tests/           # 单元测试、安全测试与 CDP 端到端测试
│  └─ package.json
├─ logo/               # MyTabs SVG 源文件与 16/32/48/128 PNG 图标
├─ log/                # 开发日志
├─ message/            # PRD、架构指南、shortcuts v1 Schema 与协作规范
└─ README.md
```
