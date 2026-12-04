---
title: "CL4R1T4S 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "CL4R1T4S 是一个由社区汇集的 AI 产品提示词与工具描述档案，截至 2026 年 11 月 16 日核对的固定版本收录了 26 个顶层资料目录、82 个普通文件。它最实用的价值，是把多家 AI 产品的系统提示词、工具接口和会话材料放在同一个地方，方便横向比较不同产品怎么给模型定角色、写规则，"
tags: ["research"]
---

# CL4R1T4S 研究报告

## 结论摘要

CL4R1T4S 是一个由社区汇集的 AI 产品提示词与工具描述档案，截至 2026 年 11 月 16 日核对的固定版本收录了 26 个顶层资料目录、82 个普通文件。它最实用的价值，是把多家 AI 产品的系统提示词、工具接口和会话材料放在同一个地方，方便横向比较不同产品怎么给模型定角色、写规则，也方便给安全评审提问题。

打个比方，它更像一本由社区收集的“各家餐厅后厨菜单剪报”：你能借它研究同行怎么设计菜单和分工，但剪报本身不能证明后厨今天实际怎么做菜，也不能证明谁拿着库房钥匙。实际产品的现行策略、提示词完整性和工具授权，仍需以厂商文档、正式源码或授权环境中的运行记录为准。

Claude Code 是本报告的重点案例。[工具与提示词专题](claude-code.md)逐段核对 2026 年 11 月的 Claude Code Fable 5.2 条目，覆盖工具接口、主系统提示、会话上下文和技能文档，并用文件修改和工具发现两条路径与 Anthropic 官方文档对读。

## 1. 研究对象与版本

| 项目 | 内容 |
| --- | --- |
| 主研对象 | `elder-plinius--CL4R1T4S`，面向 AI 产品与安全研究人员的社区文档档案 |
| 研究日期 | 2026-11-16 |
| 研究依据 | `main` 的 `93a584765460c2fb0ad58380bba476f2149df138`，提交于 2026-11-09 23:48:58 UTC。README 与许可证按同一提交读取。[分支引用](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/refs/heads/main) · [固定版本](https://github.com/elder-plinius/CL4R1T4S/tree/93a584765460c2fb0ad58380bba476f2149df138) · [提交元数据](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/commits/93a584765460c2fb0ad58380bba476f2149df138) |
| 研究深度 | 档案结构、贡献流程、提交记录与采用边界，重点材料详见 [Claude Code 专题](claude-code.md) |
| 许可证 | 根目录 `LICENSE` 为 GNU AGPL v3。各条第三方材料的来源和再分发权限须逐项核实。[固定版本许可证](https://github.com/elder-plinius/CL4R1T4S/blob/93a584765460c2fb0ad58380bba476f2149df138/LICENSE) |

## 2. 解决的问题

| 问题 | 档案的价值 | 需要补充的证据 |
| --- | --- | --- |
| 多家产品的提示结构缺乏共同的查阅入口 | 按厂商或产品聚合，可横向观察角色、工具和工作流的表达形式 | 厂商资料可确认适用版本、客户端与功能范围 |
| 历史资料可能被修改或改名 | Git commit 可固定同一批资料，blob 标识可追踪文件内容变化 | 文件提交时间和模型实际采集时间分别取证 |
| 安全评审需要知道哪些决策进入模型上下文 | 文本提供评审问题，例如工具描述与真正的调用权限由谁控制 | 运行时授权、租户隔离、凭据注入和审批由实际系统验证 |

## 3. 核心能力与边界

| 能力 | 实现与证据 | 边界 |
| --- | --- | --- |
| 多产品归档 | 固定 Git 文件树有 26 个顶层资料目录、82 个普通文件。根层是 README 与许可证，其他 80 个文件分布在资料目录。全树含 36 个 `.md`、35 个 `.txt`、4 个 `.json`、3 个 `.mkd` 与 4 个无扩展名文件。[固定文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1) | 顶层目录是仓库分类，真实产品覆盖以具体条目为准。文件扩展名只描述存储格式。 |
| 文本与工具材料并存 | 固定文件树中有厂商目录将提示材料与工具描述分为不同文件，README 也将工具材料列入收录范围。[固定文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1) · [README](https://github.com/elder-plinius/CL4R1T4S/blob/93a584765460c2fb0ad58380bba476f2149df138/README.md#L1-L5) | 工具描述可帮助理解模型接收的接口信息，实际注册、权限与执行行为取决于所属产品的运行时。 |
| 版本追踪与贡献 | README 约定通过 PR 提交资料，提供模型名称或版本，采集日期在已知时提供，上下文说明可选。[贡献说明](https://github.com/elder-plinius/CL4R1T4S/blob/93a584765460c2fb0ad58380bba476f2149df138/README.md#L26-L35) | 在固定文件树和贡献说明中未见跨条目统一的来源清单、结构校验或复核结果。每条资料的证据质量需单独判断。 |

## 4. 档案的组织结构

[查看档案架构与核对边界图](assets/architecture.html)。图中展示社区材料如何经 PR 固定为 Git 快照、归档内主系统提示与工具/会话材料的分工，以及外部厂商文档核对和真实运行时授权的边界。

```mermaid
flowchart LR
    subgraph Archive[CL4R1T4S 档案]
        Submission[贡献者提交 PR] --> Tree[按厂商或产品组织文件]
        Tree --> Snapshot[Git commit 固定文件树]
    end
    Source[外部资料] --> Submission
    Snapshot --> Review[研究者核对归档与变更]
    Vendor[厂商文档或正式源码] --> Review
```

| 组成 | 职责与依赖 |
| --- | --- |
| README | 给出收录目标和贡献约定，依赖 GitHub 提交与 PR 工作流。[固定 README](https://github.com/elder-plinius/CL4R1T4S/blob/93a584765460c2fb0ad58380bba476f2149df138/README.md#L26-L35) |
| 资料树 | 用目录和文件名表达资料归属与类型，固定版本下全部条目为普通数据文件或目录。[固定文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1) |
| 版本历史 | commit 固定树，blob 标识文件内容，可区分文件重命名和内容变更。[提交元数据](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/commits/93a584765460c2fb0ad58380bba476f2149df138) |
| 外部核对 | 厂商资料、正式源码或授权环境的可追溯记录，适用范围由对应产品确定。例如 Anthropic 的发布说明覆盖 Claude 网页与手机应用的核心系统提示词更新。[Anthropic 系统提示词发布说明](https://platform.claude.com/docs/en/release-notes/system-prompts/overview) |

仓库的持久状态是 Git 文件与提交历史，阅读入口是 GitHub。固定文件树中未见应用入口、依赖清单或部署配置，因此运行时组件、服务部署与性能指标对这一档案快照不适用。[固定文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1)

## 5. 代表性流程

以复核一条资料是否更新为例。输入是归档条目的路径、当前 commit 和父 commit，输出是文件名或内容变化的证据。

```mermaid
flowchart LR
    Entry[定位归档条目] --> Pin[固定当前提交和父提交]
    Pin --> Compare[比较路径与 Git blob]
    Compare --> Change[记录文件路径或内容变化]
    Change --> Verify[用一手资料核对产品版本和适用面]
```

1. 比较 `93a5847…` 与父提交 `90d4560…` 的完整文件树。父提交中的一个 `ANTHROPIC/` 下的 `.txt` 文件在当前提交改为 `.md`，其 blob 均为 `e5cbf3246614df1f53054f5672ad6aaa90aa0499`，同路径下的其余普通文件内容均一致。这次提交只变更了归档路径。[当前文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1) · [父提交文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/90d4560f1eb924ac163466412c30025fb32c4100?recursive=1)
2. Git 可以确认归档的内容身份与提交时间。文件名中的版本、实际采集时间、端侧和内容是否完整，应和相同产品、版本及渠道的一手材料核对。缺失证据时保留为仓库作者的归档归属，实际状态记为未确认。

## 6. 关键设计取舍

目录加普通文件的结构降低了阅读、贡献和历史 diff 的成本。代价是文件名承担了较多语义。厂商、产品、端侧、模型版本、采集时间和材料类型缺少统一字段，自动比较很容易把格式重命名误算成内容更新，也容易把不同产品渠道混成同一版本。按 `commit + path` 引用能够固定证据，按 blob 比较能够识别内容改动。跨产品结论还需要明确条目来源与适用条件。[固定文件树](https://api.github.com/repos/elder-plinius/CL4R1T4S/git/trees/93a584765460c2fb0ad58380bba476f2149df138?recursive=1) · [贡献说明](https://github.com/elder-plinius/CL4R1T4S/blob/93a584765460c2fb0ad58380bba476f2149df138/README.md#L26-L35)

## 7. 场景判断

| 用途 | 判断 | 采用条件 |
| --- | --- | --- |
| 观察 Agent 产品如何表达角色、工具和工作流 | 适合作为参考样本 | 固定 commit，保留来源和归属的置信度 |
| 还原某产品当前完整系统上下文或评估安全性 | 现有证据不足 | 需要可核查的产品、版本、渠道、采集环境与真实运行记录 |
| 建立回归评测或生产接入 | 适合提炼风险主题 | 使用自有或明确授权的测试资料，记录版本、期望结果和可重复验证条件 |
| 再发布或把资料批量纳入业务数据集 | 需逐项核实来源和授权 | 根许可证及条目来源均需有可追溯依据 |

## 8. 成熟度与采用成本

截至 2026-11-16，GitHub API 返回 53,168 Star、11,058 fork，仓库未归档，Releases 列表为空。近期记录包括新增文档、编辑文本和重命名，适合用 commit 固定资料版本。关注度与更新记录可说明传播范围和维护活动，资料准确度和覆盖率仍需独立验证。[仓库元数据](https://api.github.com/repos/elder-plinius/CL4R1T4S) · [发布页](https://github.com/elder-plinius/CL4R1T4S/releases) · [提交历史](https://github.com/elder-plinius/CL4R1T4S/commits/main/)

直接阅读几乎没有集成成本。需要长期使用时，主要成本在条目级核验、版本对齐与权限管理。即使目录标签一致，产品渠道和部署版本仍可能产生不同上下文。[Anthropic 系统提示词发布说明](https://platform.claude.com/docs/en/release-notes/system-prompts/overview)

## 9. 查阅方式与验证结果

最小查阅路径是从固定版本进入厂商或产品目录，记录资料类型与 `commit + path`，再以厂商资料核对关心的产品版本和渠道。静态档案使用 GitHub 读取即可。

| 已核对事项 | 验证方式与结果 |
| --- | --- |
| 版本与规模 | 通过 GitHub API 读回 `main` 引用、commit 和递归树。树未截断，26 个顶层资料目录、82 个普通文件。 |
| 档案工作流 | 核对固定 README 的 PR 贡献约定，比较当前及父提交的路径集合与 blob，复核一条真实重命名路径。 |
| 许可与发布 | 读取固定 `LICENSE` 首行并与 GitHub 识别结果交叉核对，查询 Releases API 返回空数组。 |
| 图表 | 已提供 Mermaid 概览图与基于 `diagram-design` 生成的档案结构与核对边界图（`assets/architecture.html`），并通过 `self_check.py` 与 `verify_geometry.py` 自检。 |
| 未验证范围 | 本次基于 GitHub 文件接口做只读核查。单条归档的真实性、完整性、现行部署状态及其他仓库的运行效果均未验证，未执行模型调用或端到端测试。 |

## 10. 对 Agent 项目的可借鉴点

把 CL4R1T4S 用作架构评审的参考资料。对于有工具权限的业务 Agent，系统提示词适合表达业务流程与响应规则。读取客户合同、修改记录等操作需要由应用根据独立的会话身份、租户和目标资源逐次授权。工具描述可以出现在上下文中，凭据和授权状态应保留在服务端。[OWASP LLM07:2025 系统提示词泄露](https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/)

如果要把相关风险纳入 Agent 评测，可以使用自有测试租户和合成业务数据，分别记录模型作出的工具提议、服务端授权决定及实际副作用。一个有判别力的回归用例是模拟模型提出读取其他租户的合成合同，断言服务端拒绝、审计记录能归因、响应未返回合同内容。关键指标来自执行层的实际结果，模型的自然语言答复可另行评分。[OWASP LLM07:2025 系统提示词泄露](https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/)
