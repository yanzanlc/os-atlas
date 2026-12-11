# OS ATLAS · 操作系统谱系

纯静态网站，使用 Cloudflare Workers Static Assets 部署。网页、样式、脚本、数据和 LOGO 均在 `dist/`；无需 Worker 脚本或前端编译。

## GitHub 自动部署

将本目录内容提交到 GitHub 仓库，在 Cloudflare 的 `os-atlas` Worker 中连接该仓库，并设置 Workers Builds：

| 设置 | 值 |
| --- | --- |
| 生产分支 | `main` |
| 根目录 | 仓库根目录 `/` |
| 构建命令 | 留空 |
| 部署命令 | `npx wrangler deploy` |

连接后，向 `main` 推送更改即可触发部署。请将 `dist/` 一并提交；本项目直接部署该目录中的成品静态文件。

`wrangler.jsonc` 的 Worker 名称为 `os-atlas`。本仓库不包含账户 ID、API 密钥或 Sites 管理元数据；部署授权由 Cloudflare 的仓库连接管理。

## 本地预览

在本目录运行：

```sh
cd dist
python3 -m http.server 8000
```

访问 <http://localhost:8000>。修改 `dist/` 中的文件后刷新页面即可查看。
