# 代码目录

本目录存放项目的前后端源码、构建脚本与自动化测试套件（零第三方 npm 依赖，基于 Node.js 24 内置模块）。

```text
code/
├─ frontend/     # Chrome/Edge MV3 扩展与独立 Web 起始页源码
├─ backend/      # 后端占位与本地优先架构说明（首版无需后端）
├─ scripts/      # MV3 扩展构建、PNG 图标生成、ZIP 打包与体积检查脚本
├─ tests/        # 单元/安全测试（node:test）与无头 Chromium CDP E2E 测试
├─ dist/         # 本地构建产物（已纳入 .gitignore，不提交 Git）
└─ package.json  # 工程脚本入口
```

## 常用命令

```bash
cd code
npm run check      # 语法检查、MV3 清单校验、HTML CSP 零内联脚本检查
npm run build      # 生成图标、构建 dist/extension/、打包 ZIP 并输出 gzip 体积报告
npm run zip        # 同 build，显式打包发布包 dist/browser-startpage-mv3.zip
npm run perf       # 输出首屏 JS/CSS gzip 体积报告（预算 ≤ 100 KiB）
npm run test:unit  # 运行单元与安全测试
npm run test:e2e   # 运行真实无头 Chrome/Edge CDP 端到端测试
npm test           # 串行执行 check + test:unit + test:e2e
```
