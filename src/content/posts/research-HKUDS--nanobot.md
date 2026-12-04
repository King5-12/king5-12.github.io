---
title: "nanobot：个人助手网关、共享运行器与恢复机制研究"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "nanobot 是一个面向个人持续使用的开源 AI 助手网关（本次固定研究快照为包版本 0.3.5、commit 5c71b87a）。你可以把它想成一台接管所有聊天入口和日常待办的“单机总管”：各类聊天渠道、定时提醒、长期记忆、工具调用和子代理都接在同一个网关里，不用为每个平台单独搭一套机器人，也不"
tags: ["research"]
---

# nanobot：个人助手网关、共享运行器与恢复机制研究

## 结论摘要

nanobot 是一个面向个人持续使用的开源 AI 助手网关（本次固定研究快照为包版本 `0.3.5`、commit `5c71b87a`）。你可以把它想成一台接管所有聊天入口和日常待办的“单机总管”：各类聊天渠道、定时提醒、长期记忆、工具调用和子代理都接在同一个网关里，不用为每个平台单独搭一套机器人，也不用每次开新对话都重新交代自己的偏好和项目背景。[E2](evidence.md#e2) · [E4](evidence.md#e4)

它最值钱的设计有两处：一是用一套共享运行器（`AgentRunSpec` + 共享 runner）统一调度对话、子代理和后台定时任务，减少各处行为分裂；二是在执行外部工具前先落盘 `awaiting_tools` 检查点——比如助手帮你执行一串本地或外部操作时进程突然崩了，重启后会把未知的未完成调用记为 `interrupted` 而不是盲目重跑，避免重复触发副作用。[E8](evidence.md#e8) · [E15](evidence.md#e15)

它适合做个人日常助手或单机可信环境下的助手服务，与 Pi 相比省去了大量应用层装配；但采用前必须认清两项硬边界：第一，内部 `MessageBus` 是进程内队列，不是持久化消息中间件；第二，此快照中 `restrict_to_workspace` 默认 `false`，不能当成默认沙箱使用，与 Codex 相比需要更仔细核验执行权限和工作区隔离，也不适合直接拿来做多人不可信执行或跨节点可靠调度。[E6](evidence.md#e6) · [E18](evidence.md#e18)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 类别 / 用户 | 多渠道个人助手 runtime；个人使用者、助手集成者 |
| 标识 / 上游 | `HKUDS--nanobot` · [HKUDS/nanobot](https://github.com/HKUDS/nanobot) |
| 固定源码 | [5c71b87a3ff5dca6f8467799dcb6427254fc7df3](https://github.com/HKUDS/nanobot/tree/5c71b87a3ff5dca6f8467799dcb6427254fc7df3) |
| 日期 / 深度 | 2026-10-10；标准研究，网关 / 运行器 / 记忆专题 |
| 文档版本 | 同 commit 的 README、pyproject 与源代码 |
| 范围 | gateway、bus、AgentLoop、runner、工具装配、子代理、session recovery、Dream |
| 环境 / 许可 | Python ≥3.11；该快照包版本 0.3.5；MIT，[E2](evidence.md#e2)、[E3](evidence.md#e3) |

## 2. 主要问题与项目价值

| 场景 | 问题 | 常见方案 | 项目的解决方式与边界 |
| --- | --- | --- | --- |
| 聊天助手 | 每个渠道都需重复接模型与工具 | 多套 bot 服务 | channel → inbound bus → loop → outbound 的统一路径 |
| 持续使用 | 会话、身份与项目资料易混淆 | 一份大提示词 | agent home、project root、session key 分开组织，[E12](evidence.md#e12)、[E16](evidence.md#e16) |
| 主动 / 定时任务 | 不能只等待用户每次发消息 | 外部定时脚本 | cron、heartbeat 与 Dream 接入 gateway，共享运行器，[E4](evidence.md#e4) |
| 中断恢复 | 工具可能已执行、结果未完整返回 | 全部重复执行 | runtime checkpoint 与 interrupted 结果对账，[E15](evidence.md#e15) |

## 3. 核心能力与边界

| 能力 | 实现方式 / 前提 | 边界 | 证据 |
| --- | --- | --- | --- |
| 渠道网关 | 原生 channel / bus / loop 装配，渠道需配置 | 进程内 Queue 不是持久消息中间件 | [E4–E6](evidence.md#e4) |
| 模型工具运行 | AgentRunSpec + 共享 runner | 达到 max iterations 的整理回答不等于成功验收 | [E8–E10](evidence.md#e8) |
| 工具并发 | 连续 safe 调用并行，不安全调用形成屏障 | 依赖工具 `concurrency_safe` 声明，不分析全部业务依赖 | [E11](evidence.md#e11) |
| 身份 / 项目上下文 | agent home 与 project root 分开 | 切换项目不自动换掉 SOUL / USER；AGENTS 不等同 Pi 的祖先链 | [E12](evidence.md#e12) |
| 长期记忆 / Dream | MEMORY 加载、归档与后台整理 | MEMORY 静态体积会占请求预算；整理不是瞬间一致 | [E4](evidence.md#e4)、[E13](evidence.md#e13)、[E17](evidence.md#e17) |
| 子代理 | 独立 session / prompt，复用 runner | 不继承父完整对话，结果要由父再次利用 / 验收 | [E14](evidence.md#e14) |
| 工具恢复 | 检查 awaiting_tools 等状态，保留已完成结果 | 未完成调用标 interrupted，不盲目重执行 | [E9](evidence.md#e9)、[E15](evidence.md#e15) |
| 文件 / 命令权限 | 可配置限制与 sandbox 选项 | `restrict_to_workspace` 在此快照默认 false，不能视为默认沙箱 | [E18](evidence.md#e18) |
| MCP / 工具集合 | 按配置和宿主能力装配 | 数量与可用工具会变化，不是固定清单 | [E4](evidence.md#e4)、[E19](evidence.md#e19) |

## 4. 总体架构

[默认样式架构图](assets/architecture.html)。各渠道合并为一个入口，cron / heartbeat / Dream 合并为后台任务；内部独立生命周期在正文中展开。

```mermaid
flowchart LR
    C[聊天渠道 / CLI] --> B[MessageBus]
    B --> L[AgentLoop]
    J[cron / heartbeat / Dream] --> L
    S[身份 / 记忆 / Session] --> L
    L --> R[共享 Agent runner]
    R --> M[模型 Provider]
    R --> T[工具 / MCP / 子代理]
    L --> B
```

| 组件 | 职责 / 状态归属 | 依据 |
| --- | --- | --- |
| Gateway composition | 装配 provider、工具、渠道与后台任务 | [E4](evidence.md#e4)、[E5](evidence.md#e5) |
| MessageBus | 内存 inbound / outbound 队列 | [E6](evidence.md#e6) |
| AgentLoop | session 锁、恢复、上下文、保存与响应 | [E7](evidence.md#e7) |
| Runner | 模型调用、工具批次、迭代预算、checkpoint hooks | [E8](evidence.md#e8)、[E9](evidence.md#e9) |
| Memory / Session | workspace namespace、session key、MEMORY 与归档 | [E13](evidence.md#e13)、[E15](evidence.md#e15)、[E16](evidence.md#e16) |

状态既有内存队列，也有磁盘会话 / checkpoint / memory。队列状态与落盘状态的可靠性不能互相替代。渠道会话经常由 channel / chat 路由，project 切换与 session 身份是两个轴。

## 5. 核心流程与关键概念

[查看核心执行流程图](assets/core-flow.html)。图中展示消息从 `MessageBus` 进入 `AgentLoop`、加锁恢复检查点、通过共享 runner 执行模型与工具循环，再到落盘返回渠道的完整路径。

代表路径：渠道消息进入 bus，AgentLoop `_process_message` 依次 restore → compact → command → build → run → save → respond。build 装配身份 / memory / history / skill；runner 请求模型，先保存 awaiting_tools 状态，再执行工具并记录结果，继续循环；保存最终消息，响应经 outbound 返回渠道。[E4](evidence.md#e4)、[E7–E9](evidence.md#e7)

```mermaid
flowchart TD
    A[Inbound 消息] --> B[Session 锁 / restore]
    B --> C[压缩 / 命令 / 构造 context]
    C --> D[共享 runner 请求模型]
    D --> E{执行工具?}
    E -->|是| F[保存 awaiting_tools]
    F --> G[分组并执行工具]
    G --> D
    E -->|回答或迭代限额| H[保存会话]
    H --> I[Outbound 响应]
    B --> J[未完成调用记 interrupted]
```

失败边界：中断恢复不重跑未知工具副作用；迭代限额后可能用无工具请求整理回答；工具错误、模型异常和后台 Dream 成功与否分别处理。Dream 使用受限工具集合，只有正常结果才推进游标；不能把普通会话成功等同记忆整理成功。[E4](evidence.md#e4)、[E10](evidence.md#e10)、[E15](evidence.md#e15)

`AgentRunSpec` 是可复用执行规格；bus 负责消息转移；checkpoint 负责一次 runner 的恢复；MEMORY 是长期上下文资料；subagent session 是子任务历史。这些抽象解决不同问题。

## 6. 关键设计与取舍

| 设计 | 收益 | 代价 / 条件 |
| --- | --- | --- |
| gateway 统一装配 | 个人助手功能组合较完整，[E4](evidence.md#e4) | 多渠道、后台任务同时运行时须验证退出与故障恢复 |
| 多功能共享 runner | 工具与模型行为更容易保持一致，[E8](evidence.md#e8) | 各功能仍需不同权限与上下文，不能共享一切状态 |
| safe 工具连续成组 | 并发与屏障可解释，[E11](evidence.md#e11) | 工具声明错误会破坏假设 |
| interrupted 对账 | 避免恢复时盲目重复外部操作，[E15](evidence.md#e15) | 被中断任务可能需要补偿或人工判断 |
| 全文 MEMORY | 长期偏好容易进入每轮请求，[E12](evidence.md#e12) | 文件膨胀会增加成本；需要整理与预算治理 |

## 7. 适用与不适用场景

| 场景 | 判断 | 前提 |
| --- | --- | --- |
| 个人聊天 / 定时助手 | 适合 | 配置渠道、provider、工具权限与记忆策略 |
| 单机、可信用户的工具助手 | 有条件适合 | 显式验证工作区限制与 sandbox |
| 借鉴共享运行器和 checkpoint | 适合研究 | 明确中断对账及外部操作补偿 |
| 多租户不可信命令执行 | 默认设置不足 | 独立身份、OS 隔离、权限与存储隔离 |
| 分布式 durable 工作流 | 需另配 | 持久队列、任务状态机与跨进程协调 |

## 8. 优点、局限与成熟度

优势是应用装配齐全且执行规格可复用；局限在默认权限、内存 bus、长期静态 memory 和中断后业务恢复。部署成本包括渠道凭据配置、后台任务状态、磁盘目录备份，以及模型 / 工具的能力匹配。

该固定提交日期为 2026-10-08 UTC。包 / README 的规模描述不能作为稳定性或性能证明。本次未做完整 gateway 长时间运行、渠道恢复或模型效果评测。

## 9. 上手路径与验证情况

官方最小路径：Python ≥3.11，安装包并初始化配置，设置 provider，再使用 CLI agent；确认基础对话后配置一个渠道并运行 gateway。源码开发路径与发布包资产不同，UI / TUI 构建需要另读对应文档。上手依据 [E1](evidence.md#e1)、[E2](evidence.md#e2)，本次未实际安装或启动。

| 核验项 | 实际结果 | 限制 |
| --- | --- | --- |
| 固定源码 | Git HEAD 和文件证据核对 | 不是最新上游版本声明 |
| gateway → loop → runner | 调用者与直接实现交叉核对 | 未接真实渠道 / 模型 |
| 工具并发 | 从源码提取函数；safe、safe、unsafe、safe 在并发模式得 `[2,1,1]`，串行模式 `[1,1,1,1]` | 只证明分组控制流，不证明所有工具声明安全 |
| 恢复 / 记忆 | 源码阶段与失败分支核对 | 未做进程崩溃端到端恢复 |
| 产物 | [隔离验证结果](../consolidation-2026-10-10/selected-behaviors-validation.json)、[统一验收记录](../consolidation-2026-10-10/validation.md) | 标准库测试，外部效果未执行 |

## 10. 研究结论与可借鉴点

- 建议：个人助手优先验证 nanobot 的应用装配；框架研究重点借鉴共享 runner、session 锁与中断 checkpoint。
- 采用条件：工作区和命令权限明确、memory 增长可控、后台失败可见、渠道与会话身份不混用。
- 反例：要求多人不可信执行或跨节点可靠调度时，现有默认运行形态不能直接满足。
- 未决问题：崩溃后遗留工具副作用、后台调度恢复、真实 provider 兼容与 memory 长期成本。应分别进行故障和长会话验证。

## 相关资料

[固定源码证据](evidence.md) · [原 Pi / nanobot 深度分析](../../comparisons/agent-runtime-foundations/prior-pi-nanobot-analysis.md) · [执行内核比较](../../comparisons/agent-runtime-foundations/README.md)
