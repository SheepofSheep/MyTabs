# 初始化 Git 仓库与项目协作规范

- 日期：2026-12-04 19:50（Asia/Taipei，UTC+08:00）
- 执行人：AI Agent（lead）
- 状态：已完成

## 解决了什么问题

仓库此前为空目录，没有 Git 版本管理，也没有统一的目录分工、Agent 协作规则和开发日志机制。需要完成以下目标：

1. 初始化 Git 仓库。
2. 建立 `log`、`logo`、`code`、`message` 四个顶层目录，分别存放日志、UI 图标、前后端代码和指导文档。
3. 编写 `agents.md`，要求 Agent 开工前先阅读 `message/` 指导文件和 `log/` 历史日志，并在每次开发完成后写日志。
4. 日志必须说明解决了什么问题、怎么解决的、目前的状态。

## 是怎么解决的

1. 执行 `git init -b main`，将仓库初始化为 `main` 分支。
2. 创建顶层目录：
   - `log/`：开发日志；
   - `logo/`：Logo、favicon 与 UI 图标；
   - `code/frontend/`、`code/backend/`：分别存放前端和后端代码；
   - `message/`：指导性 Markdown 文档。
3. 编写 `agents.md` 作为 Agent 总规范，明确：
   - 开工前必须阅读 `message/` 全部 `.md` 文件；
   - 再阅读 `log/` 最近日志（不足 3 篇全部阅读）；
   - 开发完成后必须在 `log/` 新增日志，记录问题、解决方式、当前状态、改动文件和验证结果；
   - 标准开发流程、编码规范、Git 规范与完成检查清单。
4. 编写 `message/` 指导文档，包括目录职责、开发与验证流程、日志规范、编码与 Git 规范。
5. 为每个空目录补充 `README.md`，确保目录职责清晰且可被 Git 跟踪；添加根 `README.md` 和 `.gitignore`。

## 目前的状态

已完成。Git 仓库、目录结构、Agent 规范、message 指导文档和初始开发日志均已建立；结构检查与 Markdown 链接检查通过，已提交到本地 `main` 分支，工作区干净。

## 改动文件

- `.gitignore`：忽略依赖、构建产物、环境变量、缓存和系统临时文件。
- `README.md`：项目概览、目录结构和协作入口。
- `agents.md`：Agent 开工前阅读要求、目录职责、强制日志规范、开发流程和完成标准。
- `code/README.md`：代码目录说明。
- `code/frontend/README.md`：前端代码目录占位说明。
- `code/backend/README.md`：后端代码目录占位说明。
- `log/README.md`：日志目录命名与内容要求。
- `log/2026-12-04-1950-bootstrap-project-structure.md`：本次初始化日志。
- `logo/README.md`：Logo 与 UI 图标目录约定。
- `message/README.md`：指导文档索引与维护规则。
- `message/01-项目结构与职责.md`：目录用途与文件放置规则。
- `message/02-开发与验证流程.md`：任务执行与验收流程。
- `message/03-日志规范.md`：开发日志强制要求与模板。
- `message/04-编码与Git规范.md`：代码风格、安全与 Git 提交规范。

## 验证记录

- 必需路径存在性检查：19 个必需文件/目录全部存在。
- Markdown 文件检查：12 个 Markdown 文件，本地链接全部有效，代码围栏均成对。
- `git diff --cached --check`：通过，无空白符错误。
- Git 提交检查：首次提交已完成，`git status --short --branch` 显示工作区干净。

## 备注与后续事项

- 后续开发前请先按 `agents.md` 阅读 `message/` 与 `log/`。
- 后续每次开发完成后新增日志，不覆盖本文件。
