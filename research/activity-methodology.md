# 项目活跃状态核验方法 / Activity verification methodology

核验日期：2026-12-11。此文件和 `dist/activity.json` 是人工研究快照，不是实时监测服务。来源记录于每个已判定条目的 `source`，英文依据记录于 `basisEn`。

Reviewed on 2026-12-11. This document and `dist/activity.json` form a manually researched snapshot, not a live monitoring service. Each classified record includes its source and an English explanation.

## 分类口径 / Classification

- `active`：有可核验的当前开发、发布、持续维护或仍生效的官方支持依据。源码仓库证据优先采用项目官方仓库或明确标识的官方镜像；近期提交记录是维护信号，并非所有版本均获支持的保证。
- `inactive`：有明确的项目终止、停止开发、退役，或该节点所代表的明确产品版本结束支持的证据。此标签不表示软件无法运行，也不否认第三方保存工作。
- `unknown`：证据不足、来源过旧或条目范围混合。只有 `status` 字段的未知条目不在页面显示缺证据警告；它们仍显示于“全部”。

- `active`: Verifiable current development, releases, maintenance, or an applicable official support statement. Repository evidence uses project repositories or explicitly identified official mirrors. Recent source activity is an observable maintenance signal, not a promise that every release is supported.
- `inactive`: An explicit project conclusion, development cessation, retirement, or end of support for the particular named historical product. This does not mean the software cannot run or that third-party preservation has ceased.
- `unknown`: Insufficient, stale, or ambiguous evidence. Unknown records carry only a status unless there is a specific documented scope caveat. They remain visible under All without individual warning labels.

## 范围与边界 / Scope and boundaries

1. 项目与版本分开判断。Windows NT、Windows Server、GNU、BSD 等系列不能因为某个旧版本退出支持就整体判为不活跃；例如 Windows NT 4.0 的退役证据只用于该版本节点。旧 Red Hat Linux 与 RHEL、CentOS Linux 与 CentOS Stream 分开记录。
2. 不从节点年份、后继数量、CSV 颜色、`2100`、`upstreamActive`、`upstreamEndYear`、`endYear` 或图中线段终点推断维护状态。Eylenburg 的绘图数据不是本数据集的当前维护证明。
3. 仓库归档或停止推送，可能意味着迁移、镜像停用、只读发行镜像或开发暂停，不能单独证明整个项目终止。本轮特意排除了已归档的 AOSP GitHub 镜像和迁移中的 UBports 问题库这种误判。
4. “长期没有发布”不等于项目终止。若只有旧版本号、陈旧网页或无法访问的官方网站，保留未知，不按时间阈值自动判死。
5. 商业支持结束、原始部署关闭、社区复兴和后继实现属于不同范围。CTSS 记录原 MIT 服务结束；Multics 原参与者社区明确记录新的系统软件更新，因此标记社区复兴后的维护活动。模拟器本身有更新而旧系统仅能运行，不足以判定旧系统活跃。
6. 不沿谱系自动继承状态。已结束的 CMU Mach 研究项目与仍维护的派生内核分别判断；原 Berkeley CSRG 历史发行版本与现代 BSD 项目分别判断。
7. 本轮用 2026 年的明确发布、代码活动和有效维护说明优先覆盖主流项目；近期证据窗口只是积极证据的选择方式，不是把窗口之外项目判为不活跃的规则。遇到官方维护期跨越 2026 年的产品，可用仍适用的生命周期资料。
8. Windows 10 的节点涵盖不同版本和付费扩展支持范围，本轮保留未知，附官方 ESU 来源；不把普通支持结束日期当作所有 Windows 10 产品统一停更的日期。

1. Assess a project separately from a particular release. A retired Windows NT or Server version does not retire its whole family. Original Red Hat Linux is distinct from RHEL; CentOS Linux is distinct from CentOS Stream.
2. Do not infer maintenance from age, descendant counts, CSV colors, 2100, upstream activity flags, or plotted endpoints. Eylenburg's historical plotting data is not current maintenance evidence here.
3. Archival and stale repositories can result from migration or abandoned mirrors. They do not independently prove project termination. Archived AOSP mirrors and migrated UBports issue repositories were explicitly excluded as termination evidence.
4. An old release or inaccessible website does not imply discontinuation. No automatic inactivity threshold is used.
5. Commercial support, original deployments, community revival, and successor implementations have different scopes. Multics has documented updates to its revived OS code; emulator maintenance alone would not establish that fact.
6. Status does not propagate along genealogy edges. CMU Mach and its descendants, or historical CSRG releases and modern BSDs, are assessed independently.
7. Positive current evidence prioritizes documented 2026 activity or support periods covering the review date. Older activity is not automatically negative evidence.
8. Windows 10 remains unknown here because the entry combines versions with differing extended-support conditions; its official ESU source is retained.

## 代表性依据 / Representative evidence

- [FreeBSD supported branches](https://www.freebsd.org/security/): current maintained release branches.
- [Microsoft Windows XP lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/windows-xp): explicit end of support for a specific product.
- [CentOS Linux end dates](https://blog.centos.org/2023/04/end-dates-are-coming-for-centos-stream-8-and-centos-linux-7/) and [CentOS Stream](https://www.centos.org/centos-stream/): separate products with different outcomes.
- [Funtoo official site](https://www.funtoo.org/): explicit frozen, unmaintained distribution archive; related new projects do not automatically reactivate it.
- [Multicians](https://www.multicians.org/): original-participant community records updates to Multics OS software itself.
- [CMU Mach overview](https://www.cs.cmu.edu/afs/cs/project/mach/public/www/overview.html): conclusion of the original research project.
- [McKusick's Berkeley UNIX history](https://www.oreilly.com/openbook/opensources/book/kirkmck.html): participant account of CSRG's final release and dissolution; applies to its historical releases, not all BSD descendants.
- [TU Dresden L4 announcements](https://os.inf.tu-dresden.de/L4/): explicit termination of the L4/Alpha and L4/MIPS implementations.

所有已判定记录保留可点击来源；源网页或仓库日后变化时，需要重新核验。判断不是关于系统安全、质量、购买资格或部署适用性的建议。

Every classified record retains a source URL. Changes to those pages or repositories require a new review. These labels do not assess security, quality, purchase eligibility, or deployment suitability.
