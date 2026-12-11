# Deployment · 部署

## English

OS-Folio is a static site. All website assets are in `dist/`; no build step or Worker script is required.

The existing [GitHub Actions workflow](.github/workflows/deploy.yml) deploys `main` to Cloudflare Workers Static Assets on every push. You can also run **Deploy OS-Folio** manually from the Actions tab.

Configure these repository **Actions secrets**:

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Editor token restricted to the `os-atlas` Worker |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account containing the Worker |

[wrangler.jsonc](wrangler.jsonc) selects the Worker and `./dist` assets directory. The workflow checks JavaScript syntax with Node.js 22, then runs `npx --yes wrangler@4 deploy`. Commit changed assets together. Secrets stay in GitHub Actions; do not add their values to source files. No separate Workers Builds connection is needed.

## 中文

OS-Folio 是纯静态网站，网页文件均在 `dist/`，无需构建步骤或 Worker 脚本。

现有 [GitHub Actions 工作流](.github/workflows/deploy.yml) 会在每次推送到 `main` 后自动部署至 Cloudflare Workers Static Assets；也可在 Actions 页面手动运行 **Deploy OS-Folio**。

在仓库 **Settings → Secrets and variables → Actions** 中设置：

| Secret | 用途 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 仅授权 `os-atlas` Worker 的 Editor 令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | Worker 所属的 Cloudflare 账户 ID |

[wrangler.jsonc](wrangler.jsonc) 指定 Worker 和 `./dist` 静态目录。工作流使用 Node.js 22 检查 JavaScript 语法，再执行 `npx --yes wrangler@4 deploy`。修改后的静态资源需一并提交。令牌保存在 GitHub Actions Secrets 中，不写入源码；无需另配 Workers Builds。
