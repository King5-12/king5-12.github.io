---
title: "Multica：协作工作区、评论路由与本地执行隔离研究"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "Multica 是一个让人和编码 Agent 在同一个 issue 面板里分工协作的平台，真正动手改代码、跑命令的是装在开发者机器上的本地 daemon。比如团队几个人带着几个编码 Agent 一起改同一个仓库，平时各自开终端、在聊天工具里来回贴上下文很容易乱套甚至把目录改花；Multica 把协作"
tags: ["research"]
---

# Multica：协作工作区、评论路由与本地执行隔离研究

## 结论摘要

Multica 是一个让人和编码 Agent 在同一个 issue 面板里分工协作的平台，真正动手改代码、跑命令的是装在开发者机器上的本地 daemon。比如团队几个人带着几个编码 Agent 一起改同一个仓库，平时各自开终端、在聊天工具里来回贴上下文很容易乱套甚至把目录改花；Multica 把协作收敛到 issue、评论和 squad 里，靠规范 mention 或负责人规则自动入队，再交给本地 daemon 复用本机工具和目录来执行。

它最值钱的设计是把“协作账本”和“本地执行隔离”拆清。服务端在 SQL 领取阶段先拦住同一个 Agent 对同一个 issue 的重复并发，任务到了本地 daemon 后，再按场景选同目录加锁排队（in-place）或派生独立分支并带走未提交改动快照（task worktree）。本次补齐评论触发、SQL 领取、daemon、会话与状态的完整链路。

它适合希望围绕已有本地工作目录做内部人机协作的研发团队。采用前需关注两件事：`in_review` 只是 started 类生命周期，不自动代表独立审查通过；许可证含对外托管、商业嵌入与品牌条件，不能按纯 Apache-2.0 理解。

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 类别 / 用户 | 人与 Agent 的协作平台 + 本地 daemon；协作团队、编码 worker 使用者 |
| 标识 / 上游 | `multica-ai--multica` · [multica-ai/multica](https://github.com/multica-ai/multica) |
| 固定源码 | [fbd3470eacc1a643f101d703875fb59a019facf7](https://github.com/multica-ai/multica/tree/fbd3470eacc1a643f101d703875fb59a019facf7) |
| 日期 / 深度 | 2026-10-10；标准研究，路由 / 领取 / 目录隔离专题 |
| 文档版本 | 同 commit 的 README、SELF_HOSTING、LICENSE、lifecycle 文档 |
| 范围 | Go server、Next.js UI、PostgreSQL、daemon、execenv、squad 与评论触发；模型 harness 内部不纳入 |
| 技术前提 | Go module 声明 1.26.6，[E20](evidence.md#e20)；自托管资料使用 Next.js 16 / PostgreSQL 17，[E3](evidence.md#e3) |
| 许可证 | Multica License：附加条件 + Apache-2.0 正文，[E2](evidence.md#e2) |

## 2. 主要问题与项目价值

| 场景 | 问题 | 常见方案 | Multica 的方式与边界 |
| --- | --- | --- | --- |
| 团队协作 | 人、负责人、worker 的消息散落 | 独立终端 / 聊天 | issue、comments、squad、assignment 与统一运行事件 |
| 分派任务 | worker 不知道何时执行和如何回复 | 手工启动多终端 | 标准 mention / owner 路由产生 queued task |
| 本地执行 | 平台需要使用已有目录和工具环境 | 平台直接操作用户磁盘 | daemon 绑定 runtime、领取任务并运行 provider |
| 多任务文件竞争 | 相同目录并行写入冲突 | 全局禁止并发 | in-place 同目录锁或 task worktree，隔离策略显式区分 |

## 3. 核心能力与边界

| 能力 | 实现方式 / 前提 | 边界 | 证据 |
| --- | --- | --- | --- |
| Squad 协作 | leader 通过规范 mention 分派，worker 回复再唤醒 | 合约部分靠 prompt；普通 `@name` 不必然是结构化 mention | [E4](evidence.md#e4)、[E5](evidence.md#e5) |
| 评论自动路由 | 显式 Agent / Squad 目标优先，隐式 owner 按作者 / guest 等分支 | all / 人类 member mention 不自动变成 Agent 派发；避免自触发 | [E5](evidence.md#e5) |
| 任务准入 | SQL 领取 queued、runtime 在线、同 agent 同 issue 不重叠 | 不同 agent 在同 issue 可并行；不自动消除跨任务资源冲突 | [E6](evidence.md#e6) |
| 本地 daemon | runtime 绑定、领取 context、provider 执行与事件上传 | server / daemon / provider 状态可能暂时不一致 | [E7–E11](evidence.md#e7)、[E18](evidence.md#e18)、[E22](evidence.md#e22) |
| In-place 互斥 | 同本地目录的 daemon 锁 | 不是 OS 沙箱；不协调所有外部进程 | [E9](evidence.md#e9)、[E10](evidence.md#e10) |
| Task worktree | 派生 Git worktree，复制 dirty / untracked 快照并管理 branch | branch 隔离不保证语义可合并，冲突仍需后续处理 | [E12](evidence.md#e12) |
| 上下文 | issue 必读、评论先扫描再按需展开 | 可获取完整资料不代表每次全部塞入模型 | [E8](evidence.md#e8)、[E13](evidence.md#e13) |
| 父子任务推进 | 子任务关闭规则唤醒父 assignee / leader | 唤醒后仍由 Agent 检查依赖；不是原生强 DAG 解锁证明 | [E14](evidence.md#e14) |
| 审查门禁 | 有 issue lifecycle 与状态展示 | 在状态文档 / wakeup / comment / daemon 范围，未确认与 Paperclip 相当的强 reviewer / 有限返工 gate | [E15](evidence.md#e15) |

## 4. 总体架构

[默认样式架构图](assets/architecture.html)。图把 Agent / Squad 合并为路由层，具体 providers 合并为 worker；分别保留任务领取与工作目录执行。

```mermaid
flowchart LR
    U[UI / API / Comment] --> R[Mention / Owner 路由]
    R --> Q[持久任务 / Claim 准入]
    D[(PostgreSQL)] --- Q
    Q --> A[本地 Daemon]
    C[Issue / Skills / Context] --> A
    A --> X[In-place 锁 / Task worktree]
    X --> W[Provider / Harness]
    W --> E[结果 / 评论 / 运行事件]
    E --> R
```

| 组件 | 职责 / 状态归属 | 依据 |
| --- | --- | --- |
| Server / UI | issue、comment、workspace、agent、squad 的协作事实 | [E1](evidence.md#e1)、[E4](evidence.md#e4)、[E5](evidence.md#e5) |
| Task queue / Claim | 数据库任务、runtime 绑定与领取资格 | [E6](evidence.md#e6)、[E7](evidence.md#e7) |
| Daemon | 本地任务、provider 会话、进程与事件 | [E9](evidence.md#e9)、[E11](evidence.md#e11) |
| Execenv | 用户目录快照、任务 worktree / branch 或 in-place 锁 | [E10](evidence.md#e10)、[E12](evidence.md#e12) |
| Context / wakeup | 领取时 briefing、按需展开、父子事件规则 | [E8](evidence.md#e8)、[E13](evidence.md#e13)、[E14](evidence.md#e14) |

数据库是平台事实源，daemon 与 provider 持有实际本地执行状态；目录、branch、原生 harness session 是不同资产。选择 worktree 不等同自动创建容器沙箱。

## 5. 核心流程与关键概念

[查看核心执行流程图](assets/core-flow.html)。图展示从评论与规范 mention 触发路由、SQL 准入领取，到本地 daemon 按 in-place 锁或 task worktree 执行并回传评论的完整闭环。

代表路径：issue comment → `triggerTasksForComment` 调用路由、过滤、steer 和 enqueue → 持久 queued task → `ClaimAgentTask` 按 runtime / 在线 / issue-agent 约束改为 `dispatched` → `buildClaimedTaskResponse` 加入 issue、skills 与 briefing → daemon `handleTask` → 本地锁 / worktree → `runTask` 调用 `executeAndDrain` 驱动 backend → 上传结果 / comment → 下一轮路由。[路由调用者](evidence.md#e16)、[领取链](evidence.md#e6)、[SQL 调用者](evidence.md#e19)、[执行调用者](evidence.md#e22)、[后端直接执行](evidence.md#e18)

```mermaid
flowchart TD
    A[标准 mention / Issue 事件] --> B[计算触发目标]
    B --> C[Queued task]
    C --> D{Runtime 与并发准入}
    D -->|通过| E[领取任务 / 构造 context]
    E --> F[Daemon 选择执行环境]
    F -->|in-place| G[同目录锁 / 等待]
    F -->|worktree| H[独立 branch / 快照]
    G --> J[Provider 执行]
    H --> J
    J --> K[事件 / 评论 / 后续唤醒]
```

两个容易混淆的边界：创建已分配 child issue 同时又 mention 相同 worker，可能造成重复工作，briefing 明确提示避免；子任务关闭只触发父负责人再次判断，不能直接把父任务判定成功。[E4](evidence.md#e4)、[E14](evidence.md#e14)

状态 `in_review` 属 started，`done` 才是成功关闭，`cancelled` 是取消关闭。自定义 status 名称不会自动生成 review 执行语义。task completed、issue done、独立审查通过应分别验收。[E15](evidence.md#e15)

## 6. 关键设计与取舍

| 设计 | 收益 | 代价 / 条件 |
| --- | --- | --- |
| 平台与本地 daemon 分开 | 可以复用本机工具和工作区，[E7](evidence.md#e7) | 网络失联、进程退出与 server 状态需对账 |
| 规范 mention + 隐式 owner | 自然接入聊天式分工，[E5](evidence.md#e5) | 格式及优先级必须明确；提示合约不等于强状态门禁 |
| 同 agent / issue 准入 | 防止同执行者重复并行处理一个 issue，[E6](evidence.md#e6) | 不阻止不同 agent 竞争相同文件 |
| Worktree 复制 dirty snapshot | 保留用户工作基线并隔离任务 branch，[E12](evidence.md#e12) | 合并冲突、未提交基线和多任务语义集成有成本 |
| 按需评论上下文 | 减少无关长历史，[E13](evidence.md#e13) | worker 要主动展开关键信息，需验证信息遗漏 |

## 7. 适用与不适用场景

| 场景 | 判断 | 前提 |
| --- | --- | --- |
| 组织内部人 / Agent 协作 | 有条件适合 | daemon 运维、provider、目录策略和采用许可条件明确 |
| 同仓库并行编码 | 有条件适合 | 选 task worktree，并验证合并与依赖管理 |
| 轻量聊天式 squad 分派 | 适合验证 | 使用规范 mention、避免双重派发、leader 负责验收 |
| 强审查 / 有限返工治理 | 暂不能仅凭现有状态确认 | 补验 reviewer gate 或自行建设策略 |
| 向第三方托管 / 商业嵌入 | 有许可前提 | 阅读附加条件并获得需要的商业许可 |

## 8. 优点、局限与成熟度

优势有源码支持：本地执行路径明确、领取准入与同目录互斥具体、task worktree 支持 dirty snapshot。成本是服务 + 数据库 + daemon + provider 的组合，以及分支集成和上下文约定。

许可证是采用硬条件：Part I 对第三方 hosted 服务（即使免费）及商业产品 / 服务嵌入设商业许可要求；单一组织内部使用（可多 workspace）按该条不需商业许可。UI 品牌去除另需 waiver，server / daemon / CLI 的无 UI 场景仍需保留相关 notices / 文档归属。品牌 waiver 和商业许可是不同条件。[E2](evidence.md#e2)

2026-08-10 的飞机大战三队历史试验提供协作操作经验；执行器、模型及代码版本未与此次固定快照对齐，不能由它推导 fbd 版本性能、框架排名或独立审查通过。

## 9. 上手路径与验证情况

官方最小路径：按 SELF_HOSTING 准备 server / UI / PostgreSQL，在一个 workspace 注册 agent / squad 与 daemon runtime，使用单 issue 和规范 mention 触发一次 worker。预期看到 queued / claimed task、执行事件和结果评论。[E3–E8](evidence.md#e3)

本次未安装、启动 daemon 或调用模型；如果后续在本研究工作区启动服务，开发端口须沿用用户要求的 WTE 分配流程。

| 核验项 | 本次结果 | 限制 |
| --- | --- | --- |
| 固定源码 | clean Git checkout、完整 commit 核对 | 不宣称当前最新版本 |
| 评论 → SQL → daemon → provider | 调用者与实际实现追踪 | 未跑真实 worker |
| 锁 / worktree / lifecycle | 范围、数据状态及声明核对 | 未测合并冲突、失联恢复或审查门禁 |
| 历史实测 | [原实测报告](historical-pilot.md)完整归档 | 非本版本实测；不能跨框架比较 |
| 产物验收 | [统一记录](../consolidation-2026-10-10/validation.md) | 文档与结构，不代表生产可靠性 |

## 10. 研究结论与可借鉴点

- 建议：本地编码团队可验证 Multica 的 daemon / task worktree 路径；对外产品先确认许可证条件。
- 借鉴：规范触发优先级、SQL 领取准入、dirty snapshot 工作环境、issue 评论按需展开。
- 采用条件：leader 验收、任务依赖、分支合并、失联对账与审查规则明确。
- 反例：仅凭 `in_review` 需要证明强验收，或想无条件对第三方托管时，不能直接沿用默认假设。
- 未决问题：真实多 worker 冲突、restart / offline 状态、review gate、provider 会话恢复与独立任务最终验收。应用同一小仓库任务复测。

## 相关资料

[固定源码证据](evidence.md) · [历史试验](historical-pilot.md) · [Paperclip / Multica 比较](../../comparisons/agent-team-orchestration/README.md) · [六项目总览](../../comparisons/agent-systems-landscape/README.md)
