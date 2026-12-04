---
title: "多 Agent 协作比较：Deep Agents、Raven、Autoloop、Paperclip 与 Multica"
pubDatetime: 2026-12-01T15:42:11+08:00
description: "Deep Agents 支持多 Agent 协作，主要用法是在一个开放式任务里由主 Agent 按需委派，再汇总子 Agent 的发现。Raven 与它最接近，也在任务运行时调度子 Agent。两者的区别在于：Deep Agents 默认把派工和汇总的选择交给主 Agent，Raven 的 DAG"
tags: ["comparison"]
---

# 多 Agent 协作比较：Deep Agents、Raven、Autoloop、Paperclip 与 Multica

Deep Agents 支持多 Agent 协作，主要用法是在一个开放式任务里由主 Agent 按需委派，再汇总子 Agent 的发现。Raven 与它最接近，也在任务运行时调度子 Agent。两者的区别在于：Deep Agents 默认把派工和汇总的选择交给主 Agent，Raven 的 DAG 路径由程序按依赖关系决定哪个节点可以启动。[Deep Agents 委派][da-task] · [Raven 调度][raven-ready]

开放式调研优先试 Deep Agents，依赖明确且须等多路结果再推进的任务优先验证 Raven，或用 LangGraph 的显式流程承载 Deep Agents。外部事件按规则派单看 Autoloop，跨天工单、负责人和审查看 Paperclip，评论协作和本地编码工作区看 Multica。[场景选择矩阵](#6-场景与取舍)

## 1. 比较范围

截至 2026-12-01，比较使用五个项目的固定源码快照。共同问题是收到需求后，谁派活、下一步凭什么开始、人工输入落在哪里、执行器掉线后能恢复什么。Deep Agents 范围为 Python SDK，终端版与托管产品详见单项目报告。

| 候选 | 固定 commit | 本次范围 |
| --- | --- | --- |
| [Deep Agents](../../research/langchain-ai--deepagents/README.md) | `f64ab00614b641e5d939222103456c29b16f6215`（`0.7.43`） | Python SDK，主 Agent、同步与后台委派、文件后端和运行状态 |
| [Agent Autoloop](../../research/KKKKhazix--agent-autoloop/README.md) | `288a97ea4e46eefcad5c5b80a6552b061310b291` | 规则、回执、卡片和 CLI 续接 |
| [Paperclip](../../research/paperclipai--paperclip/README.md) | `e4b39da6f6304c18d40dff13a5c7d224b3bf50fd` | issue、heartbeat、依赖、审查与问题回答递送 |
| [Multica](../../research/multica-ai--multica/README.md) | `fbd3470eacc1a643f101d703875fb59a019facf7` | 评论与 Squad 路由、任务领取和本地执行 |
| [Raven](../../research/EverMind-AI--Raven/README.md) | `c3d28213036c6c67c9290a26b95eee8ed05c40ec` | 异构 Worker、DAG 依赖、输出引用与恢复 |

Deep Agents 与 Raven 在单次任务内的并行和交接上重叠。Autoloop、Paperclip、Multica 的公开实现分别围绕事件、工单和本地协作推进事项，可由这些外层系统派发一次 Agent 执行。具体组合仍需实现接入协议。

## 2. 核心路径

| 项目 | 触发 → 决策 → 执行 | 持久状态和执行边界 |
| --- | --- | --- |
| Deep Agents | 用户请求 → 主 Agent 选择 `task` 或配置好的后台子 Agent → 主 Agent 汇总 | 同步子 Agent 有独立消息上下文，可共享部分状态和配置的文件后端。后台任务另建线程与运行记录，主图保存任务 ID。跨进程恢复依赖检查点和后台服务的持久化。[同步输入与输出][da-context] · [后台启动][da-background] |
| Autoloop | 事件或 cron → `rules.json` 匹配 `source/types` 和目标 Agent → Worker 拉取并启动 CLI | Hub 用 SQLite 保存事实、run、card、timer。Worker 保留执行文件，CLI 管理对话历史。Node Host 可同机部署 Hub 与 Worker，也可分开。 |
| Paperclip | issue 变化或其他唤醒 → heartbeat 队列、owner 和执行政策 → adapter 或符合条件的 native runtime | PostgreSQL 保存组织、issue、wake/run 和审查事实。执行上下文取决于 continuation 路径、adapter 及 workspace 配置。 |
| Multica | issue/comment → 解析显式 mention、回复对象和负责人等路由 → SQL claim → daemon → provider | PostgreSQL 保存 issue、task 和事件，本地 daemon 管理目录、分支与 provider。可选 task worktree，或使用 in-place 目录锁。 |
| Raven | 调用 DAG 工具 → 校验图、计算就绪节点 → 并发调度不同后端 → 下游引用输出 | 运行时持有 DAG、节点状态和结果引用，后端持有自身会话。Python runtime 内的 backend registry 负责装配不同执行器。 |

Deep Agents 与 Raven 的任务路径见[派工与汇合对照图](assets/delegation-vs-dag.html)。各自组件见 [Deep Agents](../../research/langchain-ai--deepagents/assets/architecture.html) · [Autoloop](../../research/KKKKhazix--agent-autoloop/assets/architecture.html) · [Paperclip](../../research/paperclipai--paperclip/assets/architecture.html) · [Multica](../../research/multica-ai--multica/assets/architecture.html) · [Raven](../../research/EverMind-AI--Raven/architecture.md)。

| 单任务能力 | Deep Agents | Raven |
| --- | --- | --- |
| 决定何时并行 | 同一模型回复可发出多个同步 `task` 调用。可选后台任务可独立运行，主 Agent 能继续处理对话。[并行用例源码][da-parallel] · [后台实现][da-async] | 有依赖和就绪节点集合。独立节点受并发限额约束，复用同一个有状态实例的节点串行。[调度][raven-ready] |
| 交接上下文和结果 | 普通子 Agent 收到该子任务描述作为起始消息。结果以最终文本或结构化数据回到主 Agent，可通过文件路径交接长材料。每个子 Agent 可配置模型和工具，也可传入预编译图。[子任务配置][da-spec] · [预编译图][da-compiled] · [结果返回][da-result] · [长结果写入文件][da-files] | 下游节点显式引用指定的上游文本或文件，注册的后端可装配不同执行器。[DAG 与输出引用](../../research/EverMind-AI--Raven/evidence.md#e8) · [后端边界](../../research/EverMind-AI--Raven/evidence.md#e29) |
| 两路任务何时汇合 | 主 Agent 默认根据工具结果决定如何继续。硬性要求两路结果通过时，可由应用校验结构化结果，在 LangGraph 显式配置依赖和通过条件。[SDK 返回图][da-graph] · [结果返回][da-result] | DAG 检查依赖节点完成且已结算才能放行。业务验收仍需配置或增加独立检查，该快照的默认判定存在异常时放行的路径。[就绪条件][raven-ready] · [判定边界](../../research/EverMind-AI--Raven/evidence.md#e12) |

## 3. 用同一件事比较

设想一条缺陷反馈需要先调查，再分别修复和设计验证，最后在两路结果都可用时汇合，涉及上线时由人决定。

- **Deep Agents** 可以让主 Agent 先调查，再依据反馈决定是否分别调用修复和验证子 Agent。同步调用返回结果后，主 Agent 可以追问或补查。若两路工作都耗时，可把子任务配置成后台任务。应用需要以程序校验两份交付是否通过，并将上线权限限制在需人工审批的工具或业务接口。[工具调用路径][da-task] · [后台实现][da-async] · [工具审批装配][da-approval]
- **Autoloop** 可以给调查、修复和验证配置独立的 Agent。调查轮通过 `events` 回执发出预先允许的事件类型，下游规则据此派发。规则决定可发事件的来源与类型，内核从上游 run 推导 hop 并递增，超限后停止派发。若要等两路结果都成功才继续，需要额外维护事项级关联、完成状态、去重和汇合条件。现有核心路径核对的是事件匹配、排队和回执，未见通用 DAG 的依赖就绪与结果汇合实现。 [路由与排队](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L183-L253) · [派生事件](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L410-L445)
- **Paperclip** 可以让修复、验证各自拥有 issue 和负责人，再用 blocker 及工作区 finalize 结果控制后续 issue 的就绪。审查政策可以推进审核、打回负责人或在有限返工后升级。其推进依据有明确的组织和交付状态，适合把责任、验收与后续任务放在同一控制面。 [依赖与交付条件](../../research/paperclipai--paperclip/evidence.md#e9) · [审查策略](../../research/paperclipai--paperclip/evidence.md#e10)
- **Multica** 可以让 Squad leader 围绕 issue 通过 mention 分派，也可拆子任务。子任务关闭会唤醒父任务负责人或 leader，后者再判断取消的子任务是否仍有必要，以及如何汇总。执行在 daemon 上，可用 task worktree 隔离同一仓库的并行改动，仍需明确如何集成分支和验收。 [Squad 约定](../../research/multica-ai--multica/evidence.md#e4) · [父任务唤醒](../../research/multica-ai--multica/evidence.md#e14) · [worktree](../../research/multica-ai--multica/evidence.md#e12)
- **Raven** 可以把调查、修复、验证和汇总描述为 DAG 节点，给汇总节点声明两个依赖。运行时计算所有依赖已完成且已结算的就绪节点，并允许下游显式引用上游输出或文件。共享有状态 instance 的节点串行，独立节点在并发限额内执行。若“完成”需要强质量门禁，须核对判定配置和独立验证，因为该快照的默认 judge 存在异常时放行的分支。 [图与输出引用](../../research/EverMind-AI--Raven/evidence.md#e8) · [就绪与并发实现](https://github.com/EverMind-AI/Raven/blob/c3d28213036c6c67c9290a26b95eee8ed05c40ec/raven/agent/subagent/dag_runner.py#L545-L616) · [判定边界](../../research/EverMind-AI--Raven/evidence.md#e12)

## 4. 人工输入与恢复

| 项目 | 人工介入的对象 | 回答后如何继续 | 关键限制 |
| --- | --- | --- | --- |
| Deep Agents | 配置了 `interrupt_on` 的工具调用，后台子任务也可报告等待人工 | 同步路径由图保存检查点，在原线程提交配置允许的决定，例如批准、修改或拒绝。后台路径要关联主图中的任务 ID 与后台服务的线程和运行记录。[工具审批装配][da-approval] · [中断与恢复用例源码][da-hitl-test] · [后台实现][da-async] | 部署方需配置适合跨进程恢复的检查点。自动通知有异步入口及服务环境条件。工具审批和工单验收是两个不同动作。 |
| Autoloop | run 通过 `ask` 发出的卡片 | run 结束，卡片保存原 session。回答生成 `card.answered`，下次领取得到原 ID 和 `context.answers`，适配器启动 CLI 续接。 | 原 CLI 历史须可访问。换 Agent、会话仍在用或部分续接失败会影响复用。`askFirst` 由提示词表达，执行权限由底层沙箱落实。 |
| Paperclip | issue 上的交互问题、独立审查阶段 | 按模式与上下文尝试 native 问题递送，或对合适的 assignee 发幂等 wakeup。continuation 校验 owner/来源并装配上下文。 | 同一个回答入口可以有多条执行路径。是否沿用 provider session 取决于实际 runtime/adapter；问题回答与审查策略分别核验。 |
| Multica | issue 评论、回复与协作流转 | 评论可触发排队或按条件向活跃执行递送，daemon 装配 issue、评论和 provider 上下文。 | 本次核对 comment/daemon/lifecycle 路径，未确认与 Autoloop 等价的卡片绑定会话契约或 Paperclip 同等级的审核门禁。 |
| Raven | DAG 确认、节点异常裁决及特定 playbook 流程 | DAG 可等待节点裁决后继续调度。普通 DAG 的重启路径对账中断；Stint 提供独立的显式 resume。 | 需按 DAG、Stint 及后端分别验证人工介入和重启行为。 |

[Autoloop 卡片与任务源码](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L447-L513) · [Paperclip 回答递送](../../research/paperclipai--paperclip/evidence.md#e13) · [Multica 评论调用路径](../../research/multica-ai--multica/evidence.md#e16) · [Raven 恢复边界](../../research/EverMind-AI--Raven/evidence.md#e14)

并发准入、目录隔离与验收是三个不同条件。Deep Agents 隔离子任务的消息上下文，目录与命令权限还取决于业务工具和文件后端配置。Autoloop 按 group/lane 和并发配置控制领取，规则可以指向同一 cwd。Multica 另有同 agent/issue 的领取约束和本地目录锁或 worktree。Paperclip 有 adapter/workspace 准入及独立 issue 审查策略。Raven 可限制 DAG 并发和 instance 复用，目录及工具权限还取决于具体后端。[Deep Agents 文件权限][da-permissions] · [Autoloop 领取条件](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L305-L336) · [Multica SQL 与目录](../../research/multica-ai--multica/evidence.md#e6) · [Paperclip 执行装配](../../research/paperclipai--paperclip/evidence.md#e7) · [Raven 后端边界](../../research/EverMind-AI--Raven/evidence.md#e29)

## 5. 其他已研究项目的位置

| 项目 | 与 Autoloop 的关系 |
| --- | --- |
| [pstack](../../research/cursor--plugins-pstack/README.md) | 用 skills/playbook 指导宿主 Agent 如何分工、发起并行评审、验收和交付。子代理执行与会话由宿主提供。可借鉴任务执行方法，接入 Autoloop 要看目标 CLI 的技能发现和调用方式。本次比较参考 0.15.36，后续更新见 [0.15.42 研究](../../research/cursor--plugins-pstack/README.md#版本更新)。 |
| [nanobot](../../research/HKUDS--nanobot/README.md) | 个人助手应用，渠道、会话、记忆、共享 runner 和子代理整合在同一个应用运行时。它的 checkpoint 会对账一次运行内部已完成和中断的工具，Autoloop 的卡片续接发生在 CLI 执行轮之间。 |
| [imh-kernel](../../research/IndustrialMind-Dev--imh-kernel/README.md) | 私有内部底座，提供 Capability Bus、身份与权限、Graph/A2A 接入。Graph 的 RequiredAction、checkpoint 和 resume 属于工作流步骤语义；已核对的 Graph 每次选一个后继，重启后的自动续跑与并行汇合需要单独判断。 |
| [Codex](../../research/openai--codex/README.md) 与 [Pi](../../research/earendil-works--pi/README.md) | 更靠近实际 Agent 执行。Codex 本身也有子代理能力，同时是 Autoloop 直接适配的 CLI。Pi 的核心与 coding harness 提供自建 Agent 的底层组件，放到外层调度下须另核对具体 adapter。 |

## 6. 场景与取舍

| 场景 | 优先验证 | 决定性条件与采用成本 |
| --- | --- | --- |
| 开放式研究、跨资料归纳、主 Agent 需要根据发现补查 | Deep Agents | 可在 Python 应用里接入带权限的检索工具，按需分工和共享证据。业务程序负责校验引文、预算与最终交付，后台模式另需兼容服务。包元数据标注 Beta。[SDK 元数据][da-package] · [研究示例][da-example] |
| 定时巡检、Webhook 接单、等人工回答后续做 | Autoloop | 规则能表达路由，目标 CLI 支持续接，能接受 Hub SQLite 与 CLI 会话分开持久化。涉及外部写入时验证幂等。 |
| 跨团队工单、owner、预算、审查与返工 | Paperclip | 接受服务与数据库部署，能配置执行器、状态政策和实际交付路径。预算受用量报告时效约束。 |
| 围绕 issue 评论协同，编码在各自的本地目录或 worktree | Multica | 验证 daemon、provider、分支集成和评论路由，使用范围符合对应版本许可证的附加条件。 |
| 一个任务内有明确依赖，必须等多路交付通过再汇合 | Raven，或显式 LangGraph 流程承载 Deep Agents | Raven 能直接表达异构执行器、依赖和输出引用，该快照标注 pre-alpha，需确认判定、隔离和重启。已有 LangGraph 的团队可在外层图写清依赖与校验，由 Deep Agents 处理节点内开放任务。[Raven 调度][raven-ready] · [Deep Agents 图接口][da-graph] |
| 企业能力治理、身份与 A2A，或按节点要求人工输入 | imh-kernel | 适用于内部底座研究。Graph、PydanticAI 和远端 A2A 的暂停、恢复与状态归属需逐条对齐。 |
| 已有宿主执行器，主要缺研发剧本与验证习惯 | pstack 的方法 | 需要宿主提供子代理、工具和验证权限。 |

上层调度与执行层可以组合。Autoloop 已有 Codex CLI 适配源码。若考虑让 Autoloop 或 Paperclip 调用 Deep Agents，或触发 Raven 的整项 DAG，需验证适配方式，并明确结果如何回传、谁重试、谁持有任务 ID 和人工等待状态。

## 7. 从第一性原理看长期架构

从一张可能跨天的缺陷工单出发。调查和修复可以换模型，负责的人可以改派，审批可以等到明天。恢复时需要知道同一事项的目标、责任人、产物版本、验收结果和等待条件。业务事项的状态应独立于单个 Agent 运行持久化。一次运行正常退出、修复通过测试、获准发布，是三个分别需要记录的事实。

| 决策 | 责任与依据 |
| --- | --- |
| 要查什么，是否值得拆任务 | Agent 理解不完整的需求，提出计划。只有分支能独立探索、缩短等待或带来可独立验证的结果时，才为多 Agent 的交接与合并付出成本。 [Anthropic 工程实践](https://www.anthropic.com/research/building-effective-agents) |
| 哪一步可以开始，什么时候需要停 | 程序校验任务依赖、权限、预算、重试上限和产物版本，再推进状态。未知条件显式等待，必要时交给人。 |
| 什么算交付，怎么安全重试 | 按实际产物、可执行检查和授权人的决定验收。若外部操作成功但回执丢失，用业务幂等键和结果回查处理重试。 [Temporal 活动幂等说明](https://docs.temporal.io/activity-definition#idempotency) |

Paperclip 把工作事项和验收政策放在执行器之上。当前快照中，处于可唤醒状态的下游工单会等待 blocker 完成且工作区交付收尾成功。审查阶段可以打回返工，达到配置的条件后交由人工。采用它仍需验证目标 adapter 的续接、实际沙箱权限及外部动作幂等。 [依赖成功条件](../../research/paperclipai--paperclip/evidence.md#e9) · [审查与返工策略](../../research/paperclipai--paperclip/evidence.md#e10)

用工单层记录“谁负责、交付是否通过”，在执行层按任务选工具。开放式调查可把 Deep Agents 作为一个执行器，跨工具和多种执行器的固定依赖可用 Raven 或显式工作流。Autoloop 的事件回执可用于外部接单，Multica 的评论与 worktree 可用于本地编码协作。组合时用工单 ID、运行 ID、产物引用和结构化结果衔接各层。这是架构推断，跨项目接入尚未验证。[Deep Agents 结果][da-result] · [Raven 调度](../../research/EverMind-AI--Raven/evidence.md#e8) · [Autoloop 回执与回答](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L410-L513) · [Multica 工作区](../../research/multica-ai--multica/evidence.md#e12)

## 8. 证据与验证范围

核对范围包括 Deep Agents 的同步委派、并行用例、返回结果、后台任务 ID 和工具审批，以及 Autoloop 的路由与回执、Paperclip 的回答递送与审查、Multica 的任务领取与父任务唤醒、Raven 的图就绪计算与恢复边界。按控制流、状态归属和能力边界比较。此次未执行统一端到端测试或模型调用，完成率、耗时和 Token 成本未测量。

最能影响选择的验证是同一任务中一路失败、另一路成功后是否能正确停住，重启后是否能接回正在等人的任务，以及外部操作成功但回执丢失时是否会重复执行。若关键步骤要求确定推进条件，先验证合并逻辑和业务回执，再比较开放式任务质量。

相关研究 [Deep Agents 单项目](../../research/langchain-ai--deepagents/README.md) · [Paperclip 与 Multica 专项](../agent-team-orchestration/README.md) · [六项目总览](../agent-systems-landscape/README.md) · [企业底座与 Agent 执行机制](../imh-kernel-vs-agent-runtimes/README.md)

[da-task]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L938-L1018
[da-context]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L903-L936
[da-background]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/async_subagents.py#L818-L857
[da-parallel]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/tests/unit_tests/test_subagents.py#L245-L346
[da-async]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/async_subagents.py#L1560-L1645
[da-spec]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L143-L159
[da-compiled]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L804-L835
[da-result]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L841-L886
[da-files]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/filesystem.py#L3863-L3909
[da-graph]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L1027-L1040
[da-approval]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L982-L987
[da-hitl-test]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/tests/integration_tests/test_hitl.py#L64-L106
[da-permissions]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L510-L535
[da-package]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/pyproject.toml#L1-L30
[da-example]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/agent.py#L18-L59
[raven-ready]: https://github.com/EverMind-AI/Raven/blob/c3d28213036c6c67c9290a26b95eee8ed05c40ec/raven/agent/subagent/dag_runner.py#L545-L616
