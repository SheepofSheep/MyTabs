# BrowserBegainer

BrowserBegainer 项目仓库，采用按职责分区的目录结构，便于多人、多 Agent 协作。

## 目录结构

```text
BrowserBegainer/
├─ code/          # 前后端代码
│  ├─ frontend/   # 前端代码
│  └─ backend/    # 后端代码
├─ log/           # 开发日志（每次开发完成后必须新增）
├─ logo/          # Logo、favicon、UI 图标等视觉资源
├─ message/       # 项目指导性 Markdown 文档（Agent 开工前必读）
├─ agents.md      # Agent 协作规范与强制流程
└─ README.md
```

## 开始工作前

所有 Agent 必须先阅读 `message/` 下的全部指导文件，再查看 `log/` 中的历史日志，然后才能开始开发。具体规则见 [agents.md](agents.md)。

## 日志要求

每次开发完成后，必须在 `log/` 中新增日志，明确记录：

- 解决了什么问题
- 是怎么解决的
- 目前的状态

日志命名与模板见 [message/03-日志规范.md](message/03-日志规范.md)。
