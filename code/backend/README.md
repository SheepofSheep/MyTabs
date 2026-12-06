# 后端目录说明

依据 [message/PRD.md](../../message/PRD.md) 与 [message/DEVELOPMENT.md](../../message/DEVELOPMENT.md) 的产品边界：

- **本地优先、无强制后端**：本起始页首版全部核心功能（配置、壁纸、自定义图标、搜索引擎、快捷方式与收纳、JSON 迁移、完整备份）均基于浏览器本地存储（`chrome.storage.local` / `localStorage` / `IndexedDB`）完成，**无需账号、无需 API Key、无需自建后端服务**即可独立运行。
- **保留本目录的用途**：遵循仓库顶层职责划分，保留 `code/backend/` 目录以备后续可选的社区自托管能力（例如：个人自建加密同步服务、私有 API 代理以保护长期商业密钥等，遵循 `DEVELOPMENT.md` 第 6.3 节安全建议）。

如二次开发者决定新增自托管后端服务，请在此补充技术栈、安装启动命令、测试命令与 `.env.example`（严禁提交真实密钥）。
