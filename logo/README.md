# Logo 与 UI 图标目录

本目录存放 **MyTabs** 的品牌与扩展视觉资源（敞开之门与起点圆点）。

## 当前视觉资源清单

| 文件 | 尺寸 | 格式 | 用途 |
| --- | --- | --- | --- |
| `start-logo.svg` | 128×128（矢量） | SVG | 品牌主标志源文件（自适应浅/深色模式，用于 README 与文档） |
| `logo-primary.svg` | 128×128（矢量） | SVG | 深色圆角底板版主图标源文件 |
| `logo-mark-32.svg` | 32×32（矢量） | SVG | 小尺寸图标与 Favicon 源文件 |
| `icon-16.png` | 16×16 | PNG | Chrome / Edge MV3 扩展工具栏小图标 |
| `icon-32.png` | 32×32 | PNG | Chrome / Edge MV3 扩展高分屏工具栏与选项页图标 |
| `icon-48.png` | 48×48 | PNG | Chrome / Edge MV3 扩展管理页图标 |
| `icon-128.png` | 128×128 | PNG | Chrome / Edge MV3 扩展详情与安装图标 |

> 说明：PNG 位图由 `code/scripts/build-extension.mjs` 按 `start-logo.svg` 几何规范确定性生成，并与 `code/frontend/icons/` 保持一致。
