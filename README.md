# OS ATLAS · 操作系统谱系

线上网站：<https://os-atlas.yanzanlc.workers.dev>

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

## 中英文版本与历史资料

右上角可切换中文 / English。语言偏好会在本机保存，也可直接使用 `?lang=zh` 或 `?lang=en` 链接。系统详情、事件、关系说明与搜索均支持双语；搜索也可使用另一种语言的关键词。

- `dist/data.json`：原有系统、关系、历史事件与图标资料。
- `dist/catalog.json`：扩展目录、历史事件、来源记录和双语内容。资料出处及许可见 `dist/catalog-attribution.txt` 和 `RESEARCH.md`。
- `dist/translations-systems-a.json`、`translations-systems-b.json`、`translations-events.json`：原有资料的英文版本。
- `dist/i18n.js`：界面文本和语言切换。

扩展目录借鉴 Eylenburg 的操作系统时间线，并保留固定版本和逐条出处。上游绘图时段保存在 `upstreamEndYear` 等字段中；只有单独核验的结束日期使用 `endYear` 驱动存续线。产品继任、名称变化、代码继承与内核使用分别处理。

## 谱系交互与维护状态

谱系按技术家族组织，默认显示全部维护状态。可切换活跃或不活跃；暂未取得可靠证据的条目仍在“全部”中展示。维护状态依据项目发布、维护声明和结束支持记录，具体口径与来源见 `dist/activity.json` 及 `research/activity-methodology.md`。系统索引与搜索始终保留完整目录。

指针悬停在整个系统节点内即可查看简介，点击可打开完整介绍；节点旁的加减按钮用于展开和收拢后继。状态筛选会压缩隐藏的历史中间节点并保留关系类型。历史页面的年代导航可用鼠标或触屏拖动，也支持方向键、Shift + 方向键、Page Up / Down 和 Home / End。

新增图标映射在 `dist/logo-expansion.json`，图样存放于 `dist/logos/`，出处与使用说明见 `research/logo-expansion.md`。仅为适用的系统或产品系列配置图标；没有可靠图样的条目以简洁文字显示，不添加缺失提示。

谱系图和历史时间轴工具栏提供全屏按钮，按 Esc 或点击退出按钮返回。支持时使用浏览器原生全屏，否则在当前窗口铺满；详情、搜索、筛选和年代导航均可继续使用。
