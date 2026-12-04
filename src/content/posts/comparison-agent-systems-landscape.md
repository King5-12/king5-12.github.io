---
title: "六项目总览：执行内核、协作运行时与任务治理"
pubDatetime: 2026-10-12T17:23:04+08:00
description: "六个项目应按需要解决的问题选择：自建 Agent 内核看 Pi；个人助手看 nanobot；直接仓库任务执行与权限治理看 Codex；异构 worker 的 DAG 协作看 Raven；长期组织和任务审查看 Paperclip；人与 Agent 围绕 issue、评论和本地工作区协作看 Multic"
tags: ["comparison"]
---

# 六项目总览：执行内核、协作运行时与任务治理

六个项目应按需要解决的问题选择：自建 Agent 内核看 Pi；个人助手看 nanobot；直接仓库任务执行与权限治理看 Codex；异构 worker 的 DAG 协作看 Raven；长期组织和任务审查看 Paperclip；人与 Agent 围绕 issue、评论和本地工作区协作看 Multica。

它们存在重叠，也可在满足接口条件时组合。最重要的区别是“谁实际执行工具、谁保存任务事实、谁负责验收和恢复”。本次没有做统一模型的效果排名。

需要比较主 Agent 按需委派、显式 DAG、事件派单与工单治理时，见 [Deep Agents 等五项目的多 Agent 协作比较](../agent-autoloop-vs-orchestrators/README.md)。

## 1. 比较目标与口径

目标：汇总本机既有研究，补齐关键证据，回答各项目解决什么、可借鉴什么、典型场景选择谁。没有用户指定的业务场景，因此以个人助手、自建框架、仓库执行、多 worker 协作和任务治理为假设。

共同口径为执行入口、核心控制、上下文 / 状态、并发 / 隔离、协作、验收、恢复、许可证与采用成本。硬约束须按目标场景明确；源码存在一条路径不等于线上产品稳定运行。研究日期：2026-10-10。

| 项目 / 单项目报告 | 完整固定 commit | 范围 / 证据 |
| --- | --- | --- |
| [Codex](../../research/openai--codex/README.md) | `82e70121f86bc1f6fea7f2bb7bbc169d259b3c6b` | 公开 CLI / Rust runtime / SDK；不涵盖所有桌面与云端实现 |
| [Pi](../../research/earendil-works--pi/README.md) | `1cedd32724abfcb0915f76cc61b6827e2c16dbad` | ai / agent / coding-agent；durable 单列实验边界 |
| [nanobot](../../research/HKUDS--nanobot/README.md) | `5c71b87a3ff5dca6f8467799dcb6427254fc7df3` | gateway / loop / runner / memory / session |
| [Raven](../../research/EverMind-AI--Raven/README.md) | `c3d28213036c6c67c9290a26b95eee8ed05c40ec` | 原生 harness、异构 backend、DAG 与上下文 |
| [Paperclip](../../research/paperclipai--paperclip/README.md) | `e4b39da6f6304c18d40dff13a5c7d224b3bf50fd` | 组织与 issue 控制平面、heartbeat、adapter、审查 / 续跑 |
| [Multica](../../research/multica-ai--multica/README.md) | `fbd3470eacc1a643f101d703875fb59a019facf7` | 协作平台、task 领取、本地 daemon、目录执行环境 |

这是原研究固定版本的重新核对，不能读作 2026-10-10 最新上游 release 清单。官方资料使用同 commit；旧聊天 / 笔记 / 实测保留自己的时间和证据范围。

## 2. 定位、问题与覆盖范围

| 项目 | 主要解决的问题 | 提供的核心载体 | 候选关系 |
| --- | --- | --- | --- |
| Pi | 可组合的 Agent / 编码环境 | 内核库、coding session、扩展 | 与 Codex 部分同层；与 nanobot 的 runner 思路重叠 |
| nanobot | 持续可用的个人助手 | 渠道网关、共享 runner、身份 / memory | 更完整的助手应用装配；不是组织治理替代 |
| Codex | 受控编码任务执行 | turn、工具准入、交互进程、上下文 | 可作为上层平台 worker；公开实现范围需限定 |
| Raven | 异构 Agent 的协作与依赖执行 | backend、manager、DAG、charter | 是协作 runtime；与控制平面部分重叠但治理对象不同 |
| Paperclip | Agent 的组织、任务与交付治理 | company / issue / run / review | 与 Multica 部分同层；通常依赖外部 worker |
| Multica | 人与 Agent 的任务 / 评论 / 本地协作 | squad / task / daemon / worktree | 与 Paperclip 部分同层；本地执行环境是重要特色 |

依据为各项目报告第 2–5 节及[固定证据清单](../../research/consolidation-2026-10-10/evidence-manifest.json)。分层是分析归纳，不是项目官方共同分类。

## 3. 架构与核心流程差异

[默认样式层级图](assets/architecture.html)。图将各项目内部组件合并成一个节点，不画未经核对的跨项目集成箭头。

```mermaid
flowchart TB
    subgraph L1[执行内核与应用宿主]
      P[Pi：可组合内核]
      N[nanobot：个人助手网关]
      C[Codex：编码任务运行时]
    end
    subgraph L2[多 Agent 协作运行时]
      R[Raven：Backend / DAG / Context]
    end
    subgraph L3[组织与任务控制平面]
      A[Paperclip：组织 / 调度 / Review]
      M[Multica：协作路由 / 本地 Daemon]
    end
```

| 项目 | 从输入到执行 | 主要状态归属 | 关键后果 |
| --- | --- | --- | --- |
| Pi | createAgentSession → Agent.prompt → loop → 装配的工具 | AgentState / JSONL session；durable 另选 | 宿主要负责应用与执行权限；[Pi E3–E8](../../research/earendil-works--pi/evidence.md#e3) |
| nanobot | channel / bus → loop 阶段 → runner → 工具 / provider | 磁盘 session / checkpoint / memory + 内存 bus | 应用功能多，队列持久性与恢复需分别看；[N E4–E9](../../research/HKUDS--nanobot/evidence.md#e4) |
| Codex | exec / 宿主 → turn → 完整工具调用 → 准入 → 文件 / 进程 | 宿主上下文、模型投影、进程 session | 工具权限进入执行路径；[C E3–E9](../../research/openai--codex/evidence.md#e3) |
| Raven | Spine → harness → DAG / manager → backend | lane、任务 / 节点记录、backend 会话 | backend 统一但内部权限 / 证据不统一；[R E5–E12](../../research/EverMind-AI--Raven/evidence.md#e5) |
| Paperclip | issue 事件 → wakeup → claim → continuation → adapter | PostgreSQL 的组织 / issue / run；worker 另持 session | 调度与交付状态分离；[P E4–E11](../../research/paperclipai--paperclip/evidence.md#e4) |
| Multica | comment 路由 → queued task → SQL claim → daemon → provider | PostgreSQL、daemon 状态、目录 / branch、provider session | 准入与本地文件隔离是不同层；[M E4–E12](../../research/multica-ai--multica/evidence.md#e4) |

## 4. 核心能力对照

### 上下文、状态与协作

| 项目 | 上下文 / 规则 | 会话和长期记忆 | 协作方式 |
| --- | --- | --- | --- |
| Pi | 转换 hooks、分资源作用域、skills 按需 | 分支 JSONL 与 compaction；不把 durable 当默认 | 扩展 / 上层系统构建多 Agent；[E10–E19](../../research/earendil-works--pi/evidence.md#e10) |
| nanobot | agent home / project 分开，MEMORY / skills 装配 | session checkpoint、archive / Dream | 独立子代理与后台任务复用 runner；[E12–E17](../../research/HKUDS--nanobot/evidence.md#e12) |
| Codex | 项目规则、skill 目录预算、宿主状态投影 | 多阶段 memories；此快照默认关闭 | 原生 child 配置 / 会话，不自动 worktree；[E10–E16](../../research/openai--codex/evidence.md#e10) |
| Raven | provider / curator、charter、显式依赖引用 | task / result / trace，异步结果记忆 | 多 backend、DAG、instance 复用；[E8–E19](../../research/EverMind-AI--Raven/evidence.md#e8) |
| Paperclip | issue / 评论 / 文档 / continuation envelope | run / 用量 /交付事实；adapter session | owner、依赖、组织、review / return assignee；[E9–E14](../../research/paperclipai--paperclip/evidence.md#e9) |
| Multica | briefing、issue 必读、评论按需展开 | task / event / provider session | squad、mention、父子任务关闭唤醒；[E4](../../research/multica-ai--multica/evidence.md#e4)、[E13–E15](../../research/multica-ai--multica/evidence.md#e13) |

### 并发、权限、验收与恢复

| 项目 | 并发与隔离 | 任务成功 / 验收 | 中断后边界 |
| --- | --- | --- | --- |
| Pi | 声明式工具并发；同进程文件写队列；用户权限 | 默认回答 / 结束不等于业务验收 | 会话恢复与 experimental durable 分开；[E8](../../research/earendil-works--pi/evidence.md#e8)、[E16–E19](../../research/earendil-works--pi/evidence.md#e16) |
| nanobot | safe 连续批次；session 锁；workspace 限制需配置 | max iterations 整理不是成功 | 未完成工具标 interrupted；[E10](../../research/HKUDS--nanobot/evidence.md#e10)、[E11](../../research/HKUDS--nanobot/evidence.md#e11)、[E15](../../research/HKUDS--nanobot/evidence.md#e15) |
| Codex | 工具读写锁、审批 / 沙箱、进程管理 | 应由任务检查和宿主判断 | 取消不保证撤销副作用；[E7–E9](../../research/openai--codex/evidence.md#e7) |
| Raven | manager gate、lane、instance；worker 目录隔离需另看 | 默认 judge 失败开放 | 普通 DAG 对账为 interrupted，不自动重启；[E12–E16](../../research/EverMind-AI--Raven/evidence.md#e12) |
| Paperclip | 持久队列与 owner / adapter / workspace 准入 | blocker done + finalize 成功、review、有限返工 | owner / 状态 / 来源决定 continuation；外部副作用未证明恰好一次；[E9–E12](../../research/paperclipai--paperclip/evidence.md#e9) |
| Multica | SQL 同 agent / issue 串行；目录锁或 task worktree | in_review 属 started，强 reviewer gate 本次未确认 | server / daemon / provider 需对账，分支仍需集成；[E6](../../research/multica-ai--multica/evidence.md#e6)、[E10–E15](../../research/multica-ai--multica/evidence.md#e10) |

## 5. 优缺点、成本与成熟度

| 候选 | 具体优势 | 主要代价 / 采用条件 | 许可证与范围 |
| --- | --- | --- | --- |
| Pi | 核心与宿主分层、上下文转换、会话分支 | 自建应用治理 / 沙箱；durable 实验性且单 owner | MIT；core 与 coding-agent 分开看 |
| nanobot | 渠道、记忆、后台任务装配较全 | 权限显式配置、长期 memory 和恢复治理 | MIT；个人助手范围 |
| Codex | turn、进程与真实权限准入完整 | Rust / 宿主协议、平台行为与模型兼容需验证 | Apache-2.0；公开 runtime 不代表全部产品 |
| Raven | backend / DAG / charter 与显式引用 | pre-alpha，判定放行、恢复和隔离要补验 | Apache-2.0；外部后端 notices 另看 |
| Paperclip | 组织事实、持久调度、review / continuation | 服务 / 数据库 / adapter 运维；预算有报告延迟 | MIT；原生 runner 有 opt-in 条件 |
| Multica | 评论协作、本地 daemon、task worktree | 多进程对账、分支集成、审查语义需确认 | 附加商业与品牌条件 + Apache 正文 |

维护和成熟度仅记录研究快照中的直接信号。本次未对 release 活跃度、部署规模、故障率或社区规模作实时调查，不用 star 或篇幅排名。许可证证据见各项目第 1 节，Multica 限制详见[报告第 8 节](../../research/multica-ai--multica/README.md#8-优点局限与成熟度)。

## 6. 场景选择矩阵

| 场景 / 关键约束 | 优先候选 / 组合 | 决定性理由 | 前提 / 未知 |
| --- | --- | --- | --- |
| 学习并自建最小 Agent 内核 | Pi agent-core | loop 与 coding 宿主装配分离 | 自建权限、应用层与验收 |
| 个人多渠道、记忆与定时助手 | nanobot | gateway 装配渠道、记忆与后台任务 | 明确默认权限，验证长运行和崩溃恢复 |
| 直接完成仓库编码任务 | Codex；可扩展 harness 场景也看 Pi | Codex 有执行准入 / 进程治理；Pi 有组合与扩展点 | 用目标任务验证工具、模型和权限，无效果排名 |
| 混合多种 worker 的依赖任务 | Raven 受控试用 | backend registry、DAG、显式输出引用 | 加确定性验收，验证取消与重启 |
| 长期组织、owner、审查、预算治理 | Paperclip + 适配 worker | company / issue / run 与 review / continuation | adapter、工作区交付与实际 reviewer 流程验收 |
| 人与多个编码 Agent 围绕本地仓库协作 | Multica + 适配 provider | squad / comment / daemon / worktree | 规范 mention、分支集成、license 条件与 review 路径确认 |
| 强制交付成功才推进下一步 | Paperclip 配置化依赖 / review；Raven 加独立检查 | 成功条件需落到可验证状态 | 全链路实测；默认 Raven judge 不满足强门禁 |
| 不可信多人执行 | Codex 的准入可作参考；所有方案均需整体隔离验证 | 用户规则 / 目录锁 / branch 不等于 OS 隔离 | 身份、容器 / 沙箱、远端工具与资源权限 |
| 对外商业 SaaS | 先确定控制平面再审许可证 | Multica 存在对外托管 / 商业嵌入许可条件 | 产品交付范围、第三方依赖和许可条件核对 |

## 7. 比较验证

| 问题 | 本次方法 / 结果 | 结论范围 |
| --- | --- | --- |
| 项目深度可比 | 六份标准报告，各追踪入口、执行实现和失败 / 状态路径；116 处固定证据 | 可以比较结构和条件，不能比较模型效果 |
| nanobot 并发屏障 | 两个隔离函数用例均通过 | 只证明工具分组函数，不证明工具声明全部正确 |
| Raven judge 失败开放 | 四个隔离用例均通过 | 只证明返回值，不证明全 DAG 可用性 |
| Multica 历史三队试验 | [原记录](../../research/multica-ai--multica/historical-pilot.md) | 三队同场景操作经验，不是跨框架 / 新版本 benchmark |
| Paperclip 历史启动 | [版本隔离摘要](../../research/paperclipai--paperclip/historical-startup.md) | 317 版本当时启动，不能推导 e4 任务可靠性 |
| 图表 / 引用 | [统一验收记录](../../research/consolidation-2026-10-10/validation.md) | 文档与图表检查，与业务运行分开 |

本次没有共同模型、相同提示词 / 权限 / 数据 / 预算和重复次数下的六项目效果评测。因此不报告耗时、成本或任务成功率优劣。

## 8. 选择建议与未决问题

先选职责层，再选项目。研究自建 runtime 时，用 Pi 理解小内核，nanobot 理解助手装配，Codex 理解执行治理；研究多 worker 协作时，用 Raven 理解显式依赖和 backend；研究平台时，分别验证 Paperclip 的任务治理和 Multica 的本地协作。

Paperclip / Multica 存在 Codex 执行适配路径，但实际版本、session、cwd、审批与取消需要匹配。Raven 的 CLI / ACP 接口提供集成基础；本次未确认 Pi / nanobot / 所有六项目之间都有即用 adapter，不应画成任意直连。

下一轮最有价值的验证是：选同一小仓库任务，明确验收命令，在目标层级分别注入 worker 失败、进程重启、重复事件和文件冲突。它能解决当前未确认的交付、恢复、隔离和成本问题。

## 阅读入口

[研究总索引](../../research/INDEX.md) · [整理与深度审查记录](../../research/consolidation-2026-10-10/README.md) · [Pi / nanobot / Codex 专项比较](../agent-runtime-foundations/README.md) · [Paperclip / Multica 专项比较](../agent-team-orchestration/README.md)
