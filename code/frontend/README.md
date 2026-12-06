# 前端代码（Chrome/Edge MV3 扩展 + 独立 Web 预览）

原生零依赖模块化前端：无运行时构建步骤、无第三方包、无后端、默认零外部网络请求，同时兼容 Chrome/Edge Manifest V3 扩展、`http://` 静态服务与 `file://` 本地直接打开。

## 目录与模块划分

```text
code/frontend/
├── manifest.json               # Chrome / Edge Manifest V3 扩展清单（最小权限：storage + favicon）
├── background.js               # 轻量 MV3 Service Worker（点击工具栏图标直达选项页）
├── index.html                  # 新标签页 / Web 预览主入口（严格 MV3 CSP，零内联脚本）
├── options.html                # 独立扩展选项页（全屏设置工作台，防锁死兜底入口）
├── icons/                      # 扩展图标（16 / 32 / 48 / 128 PNG，由构建脚本与 logo/ 同步）
├── styles/
│   ├── tokens.css              # 设计令牌（浅/深主题、7 款线路色、3 种材质、linear() 弹簧曲线）
│   ├── stage.css               # 壁纸、舞台定位、搜索框、路线行/建议、互斥图标层、网格、悬浮 HUD、时钟
│   ├── overlays.css            # 浮层通用、快捷方式浮层、九宫格位置选择器、设置工作台与独立选项页
│   └── motion.css              # 布局编辑、可开关弹簧动效、窄屏/触屏适配、高对比与强制颜色
├── js/
│   ├── boot.js                 # <head> 同步防闪烁启动脚本（读取本地存储镜像，零网络）
│   ├── utils.js                # DOM 构造、路径读写、自绘 SVG 图标、引擎品牌矢量徽标与无障碍播报
│   ├── locales.js              # 多语言文案字典（zh-CN / zh-TW / en）与 t() 翻译函数
│   ├── constants.js            # 存储键、壁纸/锚点/线路色/动作/预设常量、默认数据与 AI 转换提示词
│   ├── pure-core.js            # 纯函数：网址/壁纸校验、内网探测、凭据告警、搜索路由、shortcuts v1 导入导出、配置迁移与完整备份
│   ├── platform.js             # Chrome MV3 / Web 平台适配层（串行写入队列、跨标签同步、后台标签页、原生 _favicon/）
│   ├── core-registry.js        # StartpageCore 二次开发注册表（Widget / Action / SearchProvider / DataProvider）
│   ├── store-media.js          # 状态存储、修订号原子提交、IndexedDB v2 资源/缓存、并发 Favicon 队列、完整备份打包与翻牌时钟
│   ├── search.js               # 搜索栏、引擎切换、路线行、本地建议与平台导航
│   ├── shortcuts.js            # 快捷方式磁贴/网格/浮层、FaviconQueue 接入、FLIP 动效、撤销、拖拽排序与归类
│   ├── menus-dialogs.js        # 引擎列表、磁贴菜单（含重取图标）、编辑器（含本地图标上传）、确认框与通知
│   ├── layout.js               # 舞台布局定位、吸附参考线与可锁定拖拽编辑模式
│   ├── settings-controls.js    # 设置控件工厂、控件状态同步与四列对齐引擎列表
│   ├── settings-sections.js    # 设置 7 大分组（含九宫格壁纸位置、语言切换、未知动作告警、凭据提醒与含资源完整备份）
│   └── app.js                  # 内置动作注册、手势/快捷键绑定、多语言静态同步、新标签页与 options.html 双入口启动
└── examples/                   # 可运行的二次开发示例（默认不加载、零额外网络请求）
    ├── countdown-widget.js     # Widget 注册示例
    ├── github-api-search.js    # API SearchProvider 注册示例
    └── README.md               # 二次开发接入指南
```

## 加载与运行

- **Chrome / Edge 扩展**：运行 `cd code && npm run build`，在扩展管理页加载 `code/dist/extension`（或直接加载 `code/frontend`）。
- **Web 预览**：直接双击打开 `index.html`，或启动静态服务 `python -m http.server 4173 --bind 127.0.0.1` 访问 `http://127.0.0.1:4173/index.html` 与 `http://127.0.0.1:4173/options.html`。

## 约定

- 界面文案优先维护在 `js/locales.js`（简体中文优先，同步提供繁体中文与英文），代码标识符使用英文。
- 严格遵守 MV3 CSP（禁止内联脚本与 `eval`），并保持默认零外部请求。
- 品牌视觉源文件统一存放于仓库根目录 `logo/`。
