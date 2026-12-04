---
title: "Pi：分层 Agent 内核、Coding Harness 与持久化边界研究"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "Pi 是一套分层设计的开源 Agent 基础库与终端编码工具（本次固定研究快照为 commit 1cedd327）。它把整套系统拆成三层：底层的 pi-ai 负责抹平不同模型供应商的接口差异，中间的 agent-core 只管最核心的模型对话与工具循环，上层的 coding-agent 才装上读写文"
tags: ["research"]
---

# Pi：分层 Agent 内核、Coding Harness 与持久化边界研究

## 结论摘要

Pi 是一套分层设计的开源 Agent 基础库与终端编码工具（本次固定研究快照为 commit `1cedd327`）。它把整套系统拆成三层：底层的 `pi-ai` 负责抹平不同模型供应商的接口差异，中间的 `agent-core` 只管最核心的模型对话与工具循环，上层的 `coding-agent` 才装上读写文件、执行命令、MCP 集成和终端交互——因此默认编码体验、文件工具和会话分支都来自 `coding-agent`，不能混为一谈归给 core。[E3–E7](evidence.md#e3) · [E20](evidence.md#e20)

它解决两个常见痛点：一是自建 Agent 时不想被重型框架把模型、工具和界面死死绑在一起；二是写代码聊到一半想退回十几步前换一种实现试试，却不想手动复制整段聊天记录。它最值钱的设计也正好对应这两点：一是小内核加清晰的宿主装配钩子（`transformContext → convertToLlm`），方便按需拼装工具与上下文策略；二是用只追加的 JSONL 日志配合 `parentId` 记录会话树，让历史审阅、摘要压缩和分叉尝试可以在同一份记录里共存。[E4](evidence.md#e4) · [E13](evidence.md#e13) · [E14](evidence.md#e14)

它适合想自建轻量 Agent 框架的开发者，或需要高度可扩展编码 CLI 的个人与团队。使用前需要明确边界：`agent-core` 初始工具为空，权限、界面与任务验收由宿主负责；默认以本机当前用户权限运行，不自带 OS 沙箱；独立实验性 `durable` 模块存在单进程 owner 与工具重放安全约束，默认 CLI 并不自动具备该保证。同时本次按当前固定源码已核对 MCP 集成路径，纠正“没有 MCP”等容易过时的概括。[E18](evidence.md#e18) · [E20](evidence.md#e20)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 类别 / 用户 | 可组合 Agent 库与编码 harness；框架开发者、编码 CLI 用户 |
| 标识 / 上游 | `earendil-works--pi` · [earendil-works/pi](https://github.com/earendil-works/pi) |
| 固定源码 | [1cedd32724abfcb0915f76cc61b6827e2c16dbad](https://github.com/earendil-works/pi/tree/1cedd32724abfcb0915f76cc61b6827e2c16dbad) |
| 日期 / 深度 | 2026-10-10；标准研究及上下文 / 状态专题 |
| 文档版本 | 同 commit 的 README、安全、MCP 与 durable 文档 |
| 范围 | pi-ai、agent-core、coding-agent；durable 只核对模块设计与限制 |
| 许可证 | MIT，[E2](evidence.md#e2) |

本机材料中的 Pi 即上述仓库；旧名称 / 链接不作为此次固定版本标识。

## 2. 主要问题与项目价值

| 场景 | 问题 | 常见方案 | Pi 的方式与边界 |
| --- | --- | --- | --- |
| 自建 Agent | 大框架把模型、工具和 UI 绑定过紧 | 自写 provider + loop | ai / agent / coding-agent 分层组合，[E3–E7](evidence.md#e3) |
| 编码终端 | 希望按项目扩展工具、提示与交互 | fork 整个 CLI | ResourceLoader、扩展事件和 SDK 装配点 |
| 长会话分支 | 需要回到历史节点、试另一条路线 | 复制整段聊天 | JSONL 分支条目与叶路径投影，[E13](evidence.md#e13)、[E14](evidence.md#e14) |
| 中断后重放 | 工具可能已经产生副作用 | 无条件重跑 | durable 单独记录 intent / outcome，要求 replay-safe；默认 CLI 不因此自动具备该保证 |

## 3. 核心能力与边界

| 能力 | 实现方式 / 前提 | 边界 | 证据 |
| --- | --- | --- | --- |
| Agent 循环 | 原生 core：prompt / continue、模型与工具批次 | core 初始工具为空，需宿主装配 | [E4](evidence.md#e4)、[E5](evidence.md#e5) |
| 编码工具 | coding-agent 默认 read / write / edit / bash | 工具种类、策略可被扩展 / 配置改变 | [E9](evidence.md#e9) |
| Steering / follow-up | 原生队列，在循环边界接入 | 不是随时打断正在运行的任意外部副作用 | [E6](evidence.md#e6) |
| 工具并发 | 批次支持并行；含 sequential 工具时串行 | 工具作者应声明真实安全性 | [E8](evidence.md#e8) |
| Workspace / 规则 | 用户资源、项目 / 祖先资源、cwd settings 分别处理 | workspace 不等于 OS 沙箱，也不是一个统一继承作用域 | [E10](evidence.md#e10)、[E11](evidence.md#e11)、[E17](evidence.md#e17) |
| MCP | 此快照 coding-agent 已有集成与按需工具路径 | 使用 core / SDK 时仍需相应装配，不能假定所有入口相同 | [E20](evidence.md#e20) |
| 子代理 / 工作流 | 可通过扩展或上层系统构建 | 此次 README 与 core 路径不提供默认完整多 Agent 组织调度 | [E1](evidence.md#e1)、[E6](evidence.md#e6) |
| 可持久运行 | 独立 experimental durable 模块 | 单存储单进程 owner、工具重放约束；不是默认 CLI 自动保证 | [E18](evidence.md#e18)、[E19](evidence.md#e19) |

## 4. 总体架构

[默认样式架构图](assets/architecture.html)。图把 UI、资源加载与扩展归入 coding-agent 宿主，把 provider 差异归入 pi-ai；durable 作为可选独立组合层列在正文。

```mermaid
flowchart LR
    I[CLI / SDK] --> S[Coding AgentSession]
    R[资源 / Skills / 扩展] --> S
    S --> A[Agent core]
    A --> M[pi-ai / Provider]
    A --> T[装配的工具]
    S --> L[JSONL SessionManager]
```

| 层 | 职责 / 状态 | 依据 |
| --- | --- | --- |
| pi-ai | provider 流与消息标准化；外部模型调用 | [E7](evidence.md#e7) |
| agent-core | AgentState、事件、队列和模型工具循环 | [E5](evidence.md#e5)、[E6](evidence.md#e6) |
| coding-agent | SDK / CLI 会话、工具、资源、扩展生命周期 | [E3](evidence.md#e3)、[E4](evidence.md#e4) |
| SessionManager | append-only JSONL、分支关系、活动叶与模型投影 | [E13](evidence.md#e13)、[E14](evidence.md#e14) |
| durable | 实验性持久状态、工具 intent / outcome、重放策略 | [E18](evidence.md#e18)、[E19](evidence.md#e19) |

默认运行通常在本机当前用户进程中执行。JSONL 可恢复历史上下文；durable 关注中断后的执行状态；同文件写队列只保护同进程操作。三种状态边界必须分别理解。

## 5. 核心流程与关键概念

[查看核心执行流程图](assets/core-flow.html)。图中展示从 `createAgentSession` 装配到 `prompt / continue`、上下文转换、模型流响应、工具批次与 steering 回流，以及异常终止和写入 JSONL 会话的完整链路。

代表路径：SDK `createAgentSession` 装配 Agent、模型函数、上下文转换、资源和工具 → `Agent.prompt` 构造 context → `runAgentLoop` → 模型响应 → 工具批次 → 结果回流 → 检查 steering / follow-up → 结束并写入会话。直接装配及 loop 调用者见 [E3–E8](evidence.md#e3)。

```mermaid
flowchart TD
    A[createAgentSession] --> B[prompt / continue]
    B --> C[transformContext / convertToLlm / normalize]
    C --> D[Provider 流响应]
    D --> E{响应结果}
    E -->|工具调用| F[按声明执行批次]
    F --> G[工具结果 / 错误消息]
    G --> H[接入 steering]
    H --> C
    E -->|最终回答| J[检查 follow-up / 结束]
    E -->|error / aborted| K[结束并记录状态]
```

模型 error / aborted 停止 loop；不完整的工具参数不会被正常执行，而会生成错误结果。工具错误进入会话供模型继续处理，不能把“有最终回答”当作任务验收通过。[E6](evidence.md#e6)

上下文有三个不同操作：转换 hook 决定哪些消息发给模型；compaction 用 summary 和近期合法消息边界重建视图；branch 用 `parentId` / leaf 切换历史路径。它们不会把整个磁盘 workspace 自动复制成另一份。[E7](evidence.md#e7)、[E13–E15](evidence.md#e13)

Skill 目录先提供元数据；显式 `/skill:name` 在 AgentSession 的 prompt 路径调用 `_expandSkillCommand`，读取正文并去掉 frontmatter 后加入输入。发现和正文加载是不同阶段。[E12](evidence.md#e12)、[直接实现与调用者 E21](evidence.md#e21)

## 6. 关键设计与取舍

| 设计 | 收益 | 代价 / 条件 |
| --- | --- | --- |
| 小内核 + 宿主装配 | 易复用 loop、provider 和工具，[E4](evidence.md#e4) | 权限、生命周期与 UI 由宿主负责 |
| 同一会话多种投影 | 分支、压缩和历史审阅可以共存，[E14](evidence.md#e14) | 日志恢复不是外部操作的恰好一次执行 |
| 扩展事件与上下文 hook | 能改变工具与消息行为，[E4](evidence.md#e4)、[E7](evidence.md#e7) | 扩展与宿主同进程有较高权限，需信任 |
| 工具声明并发 | 调度简单可组合，[E8](evidence.md#e8) | 声明不准确会造成文件 / 业务竞争 |
| 独立 durable | 持久性约束可显式引入，[E18](evidence.md#e18) | 单 owner、重放安全性及版本成熟度要额外验收 |

## 7. 适用与不适用场景

| 场景 | 判断 | 采用前提 |
| --- | --- | --- |
| 自建轻量 Agent 内核 | 适合 | 接受自行装配工具、权限、状态和任务验收 |
| 可高度扩展的编码 CLI | 适合 | 信任扩展 / 项目资源，明确目录规则 |
| 只用 SDK 构造个人助手 | 有条件适合 | 自建渠道、调度、身份与长期记忆治理 |
| 需要强 OS 隔离的多人执行 | 需补齐 | 外部容器 / 沙箱、目录隔离和权限边界 |
| 需要可靠分布式任务平台 | 默认组合不足 | durable 单 owner 限制与上层任务队列需另行设计 |

## 8. 优点、局限与成熟度

可借鉴价值在于清晰装配边界、模型消息转换和可保留分支的历史格式。迁移成本主要是扩展 / 工具契约及宿主能力建设。默认用户权限运行与 experimental durable 是实质边界，不宜用“代码小”推导“容易实现企业治理”。

快照提交日期为 2026-10-07 UTC；本次不对当前 release、生态规模、成功率或耗时排名作判断。当前固定版本已核对 MCP 文档，因此旧研究中的功能结论应按版本阅读。

## 9. 上手路径与验证情况

官方路径：满足 README 的 Node.js 前提（该快照要求至少 22.19），安装 / 使用 coding-agent CLI 或 SDK，选择 provider，并在 SDK 通过 `createAgentSession` 开始最小会话。预计得到模型回答或默认编码工具调用。[E1](evidence.md#e1)、[E3](evidence.md#e3)

| 核验项 | 本次结果 | 限制 |
| --- | --- | --- |
| 源码版本 | 独立 Git checkout，HEAD 固定且无源码改动 | 不是最新上游声明 |
| Core / coding-agent 分层 | 装配入口与调用循环核对 | 未运行付费模型会话 |
| 分支 / compaction / 写队列 | 数据结构与直接实现核对 | 未做并发文件压力试验 |
| MCP / durable / 权限 | 文档与实现交叉核对 | 未安装依赖或启动 durable 实例 |
| 文档图表 | [统一验收记录](../consolidation-2026-10-10/validation.md) | 不代替业务运行验证 |

## 10. 研究结论与可借鉴点

- 建议：用于自建框架的核心参考，或验证可扩展编码环境；先确定使用哪一层。
- 借鉴：`transformContext → convertToLlm` 的宿主边界、带父节点的日志、工具声明的并发语义、显式引入 durable 的方式。
- 采用条件：补足运行权限、渠道 / 任务管理、成功验收和需要的可靠性。
- 反例：要求即用的审批沙箱、公司组织、多人任务治理时，单用 core 需要较多二次建设。
- 未决问题：扩展兼容、并发写实际行为、durable 中断与 replay-safe 工具的真实验证。这些应在目标宿主里用故障样例核验。

## 相关资料

[固定源码证据](evidence.md) · [原上下文笔记](context-notes.md) · [原 workspace 笔记](workspace-notes.md) · [执行内核比较](../../comparisons/agent-runtime-foundations/README.md)
