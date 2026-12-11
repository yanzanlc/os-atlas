# OS ATLAS · 操作系统谱系

线上网站：<https://os-atlas.qaq23215.workers.dev>

纯静态网站，使用 Cloudflare Workers Static Assets 部署。网页、样式、脚本、数据和 LOGO 均在 `dist/`；无需 Worker 脚本或前端编译。

## GitHub Actions 自动部署

工作流位于 `.github/workflows/deploy.yml`，名称为 **Deploy OS ATLAS**：

- 向 `main` 分支推送更改时自动部署。
- 也可在 GitHub 仓库的 **Actions → Deploy OS ATLAS → Run workflow** 中选择 `main` 手动部署。
- 工作流使用 Node.js 22，先检查 `dist/*.js` 的 JavaScript 语法，再运行 `npx --yes wrangler@4 deploy`。
- 无需构建步骤。请将修改后的 `dist/` 文件一并提交，工作流直接部署这些静态文件。

仓库的 **Settings → Secrets and variables → Actions** 需要以下两项 Secrets：

| Secret 名称 | 用途 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 仅授权 `os-atlas` Worker 的 Editor 部署令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | `os-atlas` 所属的 Cloudflare 账户 ID |

Secrets 仅在部署步骤注入环境变量，不写入仓库。GitHub 工作流仅申请 `contents: read` 权限；生产部署使用同一并发组，新的推送不会取消正在进行的部署。

`wrangler.jsonc` 指定 Worker 名称 `os-atlas`，并将 `./dist` 配置为静态资源目录。本项目通过 GitHub Actions 部署，无需另配 Cloudflare Workers Builds。

## 本地预览

在本目录运行：

```sh
cd dist
python3 -m http.server 8000
```

访问 <http://localhost:8000>。修改 `dist/` 中的文件后刷新页面即可查看。
