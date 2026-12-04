---
title: "imh-kernel 研究报告"
pubDatetime: 2026-10-12T17:23:04+08:00
description: "相关研究：与 Codex、Pi、nanobot 的深度比较 · 执行、上下文、授权与恢复专题。"
tags: ["research"]
---

# imh-kernel 研究报告

相关研究：[与 Codex、Pi、nanobot 的深度比较](../../comparisons/imh-kernel-vs-agent-runtimes/README.md) · [执行、上下文、授权与恢复专题](../../comparisons/imh-kernel-vs-agent-runtimes/mechanisms.md)。

## 结论摘要

imh-kernel 是 IndustrialMind 的可嵌入 Agent 运行与治理框架：Manager 管理会话、路由和人工输入，Capability Bus 统一执行及权限边界，Runtime 执行 Agent / 工作流，状态与记忆通过独立契约和存储后端接入。它适合作为企业业务 Agent 的公共底座；本地 Agent 的模型—工具循环由 PydanticAI 执行，Kernel 增加治理、状态、上下文和集成机制。[E02](evidence.md#e02) [E03](evidence.md#e03) [E07](evidence.md#e07)

最值得借鉴的是三组实现：声明式 Capability 与统一 Bus；依据模型实测 usage 管理上下文并保留 Skill 指令；把 Skill 激活记录与工具授权绑定。它们已经有直接源码和调用路径，超出了概念设计阶段。[E06](evidence.md#e06) [E10](evidence.md#e10) [E12](evidence.md#e12)

采用前必须明确运行模式：Graph / A2A 的人工暂停与本地 PydanticAI 循环的暂停能力不同；进程重启会收敛遗留任务并释放会话，不能据此认定任务能够自动续跑；外部写入的最终幂等仍需要业务系统配合。多实例安全性、真实业务效果及生产部署均未在本轮验证。[E08](evidence.md#e08) [E15](evidence.md#e15) [E18](evidence.md#e18) [E19](evidence.md#e19)

该仓库当前为私有仓库，四个包均声明 `Proprietary`，因此本报告按内部项目研究处理，不能视为已具备开源许可的项目。研究固定在 `v0.1.20` / `fa5f245574884d08ceaeb79f368cc068f121791f`。[E01](evidence.md#e01)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 面向企业应用开发者的 Python Agent 运行、能力调用与治理底座 |
| 项目标识 | `IndustrialMind-Dev--imh-kernel` |
| 上游 | [IndustrialMind-Dev/imh-kernel](https://github.com/IndustrialMind-Dev/imh-kernel)，访问源码、CI 和发布页需要仓库权限 |
| 官方文档 | 固定版本的 [架构入口](https://github.com/IndustrialMind-Dev/imh-kernel/blob/fa5f245574884d08ceaeb79f368cc068f121791f/docs/agent_kernel/README.md)、[消费者接入](https://github.com/IndustrialMind-Dev/imh-kernel/blob/fa5f245574884d08ceaeb79f368cc068f121791f/docs/agent_kernel/consumer-onboarding.md)、[Runtime 能力表](https://github.com/IndustrialMind-Dev/imh-kernel/blob/fa5f245574884d08ceaeb79f368cc068f121791f/docs/agent_kernel/runtimes.md) |
| 源码版本 | [完整源码快照](https://github.com/IndustrialMind-Dev/imh-kernel/tree/fa5f245574884d08ceaeb79f368cc068f121791f)，2026-10-12 查询时为 main HEAD，`v0.1.20` 指向同一 commit |
| 文档版本 | 与上述 commit 一致；README 阶段标题仍为 MVP-1.7，部分示例、目录树及 deferred 条目落后于实现，不能用其标题概括当前能力 |
| 发布 | [v0.1.20](https://github.com/IndustrialMind-Dev/imh-kernel/releases/tag/v0.1.20)，2026-10-09 发布；四个 wheel 与 SHA256SUMS |
| 研究日期 / 深度 | 2026-10-12；标准研究，包含入口与调用链、特色实现和失败边界；附本地静态验证及上游 CI 核对 |
| 研究问题 | 它是什么、如何执行 Agent、上下文与 Skill 如何治理、哪些设计可复用、采用前需补齐什么 |
| 产品范围 | 本仓库 Kernel、Core 契约、两个 Postgres 后端、内置示例、构建与 CI；不包含外部垂直 Agent、独立演示仓库或生产集群 |
| 许可证依据 | 四个 `pyproject.toml` 均为 `Proprietary`；未找到仓库根 LICENSE。Core 中个别 vendored 文件有自身许可，不等于整个项目开源 |
| 关键依赖 | Python ≥3.12；uv 固定 0.12.13；PydanticAI slim 2.37.0；MCP 2.x；A2A SDK 1.x；FastAPI；PostgreSQL / pgvector；四个自有包同步版本 |

证据口径：**源码核对**表示直接阅读固定 commit 的实现及调用者；**本地执行**仅表示本轮执行的检查；**上游 CI**表示读取该 commit 的远程结果；**分析推断**说明由实现得出的采用判断。没有将文档中的演示或历史测试视为本轮实测。详细记录见[证据](evidence.md)与[验证](validation.md)。

## 2. 主要问题与项目价值

| 用户 / 场景 | 具体问题 | 常见解决方式 | 本项目的做法 | 收益与边界 |
| --- | --- | --- | --- | --- |
| 多业务 Agent 平台 | 每个 Agent 重复实现权限、审计、超时和工具适配 | 各业务编写独立 runner 和 adapter | Manifest + Catalog + Bus 统一调用、身份、hook 与 transport | 治理位置一致；业务 handler 仍须正确声明副作用并实现业务约束 |
| 企业会话应用 | 用户澄清、审批、异步任务与聊天状态混在一起 | 直接把聊天记录作为所有执行状态 | Manager / Conversation / Task / RequiredAction 分开管理 | 可追踪暂停来源与任务归属；运行状态由不同 runtime 拥有，不能统一假设可恢复 |
| 长会话与付费模型 | 历史不断增长，工具结果占满窗口，预算来源不清 | 按字符估算或粗暴截断消息 | Provider usage、ContextEnvelope、确定性 compactor、工具结果引用与分页 | 预算有实测依据；压缩质量、模型别名窗口及引用寿命有边界 |
| Skill 生态接入 | 指令包会悄悄扩展工具权限，内容更新难追踪 | 读取目录后直接把全文放入 system prompt | Skill 投影为能力，内容固定 digest，成功激活落库后开放依赖工具 | 授权有来源与版本；不是任意 Skill 脚本执行平台，也不是插件进程沙箱 |
| 集成外部 Agent / 工具 | 本地 Python、HTTP、MCP、A2A 使用不同语义 | 每条链路分别包装 | Bus transport 与 Runtime SPI 将调用 / 任务映射到统一契约 | 可接入异构执行器；协议兼容、外部幂等和实时进度仍需逐个验证 |

以上价值由结构与实现支持；本轮没有测量开发效率提升、问答质量、延迟、吞吐或模型成本。[E02](evidence.md#e02) [E06](evidence.md#e06) [E10](evidence.md#e10) [E12](evidence.md#e12) [E16](evidence.md#e16) [E17](evidence.md#e17)

## 3. 核心能力与边界

| 能力 | 实现方式及前提 | 当前边界 | 证据 |
| --- | --- | --- | --- |
| 会话与意图路由 | 原生 Manager；每轮按 tenant / roles 构造可见 entrypoint 池，单候选直接选，多候选走 LLM selector | 示例能力并非都可由聊天路由；`agent.demo_pydantic` 为非 entrypoint。服务组装仍有模型配置前提 | 源码：[E04](evidence.md#e04) [E05](evidence.md#e05) |
| 统一能力执行 | 原生 Bus；身份、嵌套 call / task、deadline、可见性、hook、transport / runtime dispatch | Bus 没有替所有 handler 做通用 JSON Schema 参数校验；PydanticAI 工具桥在调用前单独校验 | 源码：[E06](evidence.md#e06) [E09](evidence.md#e09) |
| 本地 Agent 循环 | `runtime_kind: pydantic_ai`；声明 instructions / dependencies，启用 runtime dispatch，提供 native model gateway | 当前输出只支持 text；非默认并行参数被拒绝，不能由此推断工具绝对串行；循环中的持久暂停不支持 | 源码：[E07](evidence.md#e07) [E08](evidence.md#e08) [E09](evidence.md#e09) |
| 工作流与人工输入 | 自研 GraphExecutor；capability 节点、条件 / switch、RequiredAction、checkpoint、resume 校验 | 每次选择一个后继；当前执行路径不是原生并行 fan-out / fan-in 引擎。checkpoint 存储不等于跨重启自动续跑 | 源码及示例：[E15](evidence.md#e15) [E18](evidence.md#e18) |
| 外部 Agent | A2A SDK 真实 wire adapter；本地任务、remote handle、人工输入与返回映射 | IM 扩展 metadata、外部身份和幂等需要约定；本轮未连接真实远端，实时远端进度仍列为 deferred | 源码 / 官方规划：[E16](evidence.md#e16) |
| MCP 工具 | 原生 stdio / streamable HTTP transport；启动 reconcile 与协议 / schema pin，调用时 discover + tools/call | 每次调用建立 session；子进程收尾存在一次 CI 失败，稳定性需复核。接入需显式审查 pin 与治理字段 | 源码及 CI：[E17](evidence.md#e17) [E22](evidence.md#e22) |
| 上下文与 run history | PydanticAI 请求 hook 重建 envelope；usage 驱动压缩，provider overflow 一次压缩重试；已完成 run 可持久读回 | 不重放失败 / 崩溃 run；压缩为规则摘要，完整保留的 Skill 与当前轮内容仍占窗口；没有无限会话保证 | 源码：[E10](evidence.md#e10) [E11](evidence.md#e11) |
| 记忆 | layer / item 契约、recall、capture 与长时记忆审批；可选 Postgres 后端和 embedding | 状态默认 Postgres，记忆默认 memory，两者开关独立；记忆质量、召回效果未实测 | 源码：[E13](evidence.md#e13) |
| Agent Skills | 本地 / MCP 指令包投影、SHA-256 校验、引用文件读取、会话级 activation window | 只执行指令读取 handler；scripts / assets 列为 inventory，不自动运行。授权只在成功激活后生效 | 源码：[E12](evidence.md#e12) |
| 大工具结果 | runtime bus handle 将超限文本替换为 preview + reference，配套 `skill.tool_result_read` 分页 | 读回工具须声明 dependency；内容存储是进程内有界 LRU，重启后引用不可据此恢复 | 源码：[E14](evidence.md#e14) |
| 外部写去重 | 对有真实 task ID 的 `write_external` 调用派生幂等键，已记录成功则重放返回值 | 结果返回后才写成功记录；响应丢失 / 崩溃窗口仍依赖外部系统 honoring key，不能宣称端到端 exactly-once | 源码：[E19](evidence.md#e19) |
| 插件与可替换 Runtime | 显式 `AK_PLUGINS` 注册；Python entry point 提供 capabilities / listeners / runtimes；有 C1–C14 conformance 契约 | 第三方包为同进程代码，非安全沙箱；可替换 runtime 要自行兑现上下文、取消、状态等约定 | 源码 / 官方声明：[E20](evidence.md#e20) |
| 权限、策略与审计 | tenant / roles、依赖 allowlist、默认开启的 side-effect listener、审计与 OpenTelemetry 接口 | 默认 HTTP identity 信任请求头；生产身份验证由宿主或可信网关提供。审计有持久化实现，但不是完整合规产品验收 | 源码：[E03](evidence.md#e03) [E06](evidence.md#e06) [E21](evidence.md#e21) |
| SSE 与流式输出 | Manager 事件与 task event projection；Runtime SPI 使用 RunEvent stream | 事件 broker / replay 存储是进程内；PydanticAI 先完成循环再 yield 缓存事件，GatewayModel 的 token stream 明确未实现 | 源码：[E03](evidence.md#e03) [E07](evidence.md#e07) [E23](evidence.md#e23) |

## 4. 总体架构

[查看完整架构图](assets/architecture.html)（默认 diagram-design 样式，1280×720）。图中聚合组件用于说明调用关系，不代表每个方框都应独立部署；存储与模型是可替换依赖。

```mermaid
flowchart LR
  U[宿主应用 / HTTP 客户端] --> M[Manager：会话、路由、人工输入]
  M --> B[Capability Bus + Catalog]
  B --> R[RuntimeDispatchBridge]
  R --> P[PydanticAI 本地 Agent]
  R --> D[Graph / A2A 委托 Runtime]
  P --> G[LLM Gateway / 宿主模型接口]
  P -->|工具调用| B
  D -->|Graph capability 节点| B
  B --> T[能力 handler / HTTP / MCP 等 transport]
  M --> S[状态存储]
  R --> S
  P --> C[上下文 / Skill window / 记忆接口]
```

| 组件 / 包 | 职责 | 主要依赖与边界 | 关键证据 |
| --- | --- | --- | --- |
| `imh_kernel_core` | Capability authoring、manifest / call、runtime / state / memory / LLM 契约及测试 doubles | 可独立安装；不导入 Kernel 或 Postgres 后端 | [E02](evidence.md#e02) |
| `imh_kernel.manager` | HTTP 调用、会话 ownership、路由、输入装配、审批 / 澄清、排队与响应投影 | 调用 Bus 和 store；由 import contract 防止依赖 samples | [E03](evidence.md#e03) [E04](evidence.md#e04) |
| `registry` / `bus` | 组装声明、注册能力与 Runtime；统一可见性、调用上下文、hook 与 transport | 能力目录是授权和执行共同依据；Bus 不反向依赖 Manager | [E06](evidence.md#e06) [E07](evidence.md#e07) |
| `runtime_plugin` / `runtime_state` | Runtime SPI 适配、事件语法、任务归属、terminal 写入、history 与 Skill handles | 区分 kernel-owned 与 delegate-owned state | [E07](evidence.md#e07) [E08](evidence.md#e08) |
| PydanticAI runtime arm | 模型—工具循环、预算、上下文、Skill 工具窗口、工具错误恢复 | 框架拥有循环；通过 gateway / Bus handles 使用平台机制 | [E09](evidence.md#e09) [E10](evidence.md#e10) |
| GraphExecutor / A2A adapter | 确定性节点执行与暂停，或委托远端 Agent | 任务 / 暂停由执行器或 adapter 持有；能力不与本地循环完全等价 | [E15](evidence.md#e15) [E16](evidence.md#e16) |
| `imh_kernel_state_postgres` | 会话、消息、任务、人工输入、artifact 元数据、审计、history、activation、write-once 等持久化 | Kernel 默认状态后端；连接在 lifespan 打开，迁移由交付侧 Flyway 执行 | [E03](evidence.md#e03) [E11](evidence.md#e11) |
| `imh_kernel_memory_postgres` | 记忆 layer / item 与检索后端 | 独立于状态后端选择；vector 路径需要 pgvector / embedding 配置 | [E13](evidence.md#e13) |

实际部署可以把四个 wheel 安装到宿主应用，也可以使用 FastAPI server 入口。四个包采用同步版本，Kernel 硬依赖其余三个；业务插件作者可仅依赖 Core，降低与运行实现的耦合。wheel 包含 registry、静态演示页面及 Flyway SQL，运行不要求保留源码树。[E02](evidence.md#e02)

状态持久化与执行恢复必须分开判断：Postgres 保留任务、审计和已完成 history，但 live-turn、steer、事件 broker、部分引用内容属于进程内状态。当前启动 reconciliation 会取消遗留任务 / 人工输入并清理 marker；共享数据库上的多副本 ownership、租约和恢复竞争本轮没有验证。[E03](evidence.md#e03) [E14](evidence.md#e14) [E18](evidence.md#e18)

## 5. 核心流程与关键概念

### 5.1 代表路径：执行内置 PydanticAI demo 并调用工具

选择 `agent.demo_pydantic → skill.echo`，因为它包含声明、Manager、Bus、Runtime、模型接口、工具桥和 task / audit 的完整链路。内置 demo 为 `entrypoint: false`，需要显式 capability 调用或开启的 ops 路由；不能假设向默认聊天入口发消息一定选中它。源码中的端到端测试替换 provider seam 为 FakeLLMGateway，其余组装走内置能力；本轮阅读了该测试，没有在本机执行。[E24](evidence.md#e24)

[查看调用时序图](assets/core-flow.html)。为突出控制权转移，图中省略 identity dependency、router、hook 和存储调用；正文补齐这些步骤。

```mermaid
sequenceDiagram
  participant M as Manager
  participant B as Bus / Runtime Bridge
  participant R as PydanticAI Runtime
  participant G as LLM Gateway
  participant T as skill.echo
  M->>B: CapabilityCall（显式能力 / 路由结果）
  B->>R: RunRequest + FoundationHandles
  R->>G: model request
  G-->>R: tool call
  R->>B: 校验后 invoke skill.echo
  B->>T: 执行 handler
  T-->>B: CapabilityReturn
  B-->>R: tool result
  R->>G: 带工具结果的后续请求
  G-->>R: 最终文本
  R-->>B: 缓存事件 + artifact + completed
  B-->>M: 终态写入后返回结果
```

1. **输入与入口**：HTTP dependency 构造 identity，Manager 核对会话归属并写用户消息。普通消息通过可见 entrypoint 池选择能力；显式调用直接指定 demo。输入装配缺必填字段时在 Manager 层产生澄清。[E03](evidence.md#e03) [E04](evidence.md#e04) [E05](evidence.md#e05)
2. **执行上下文**：Manager 生成含 tenant / user / conversation / correlation / deadline / task 等字段的 `CallContext`，创建任务并完成入口策略检查，再调用 Bus。上下文是结构化身份与调用信息，不是全量聊天记录。[E04](evidence.md#e04) [E06](evidence.md#e06)
3. **Bus 治理**：Catalog 解析 capability；Bus 在 handler / runtime 前检查 tenant / roles、调用深度、before hook 与外部写去重，然后按 `runtime_kind` 选择 Bridge 或 transport。嵌套调用绑定上下文并在 finally 恢复。[E06](evidence.md#e06)
4. **Runtime 组装**：Bridge 确定 state ownership，为本地 Agent 绑定 task observer、history、Skill window 等 handles。PydanticAI arm 根据 manifest 编译 Agent、instructions 和工具，工具集合由 allowlist 与 dependencies 共同限定。[E07](evidence.md#e07) [E08](evidence.md#e08) [E09](evidence.md#e09)
5. **模型与工具循环**：运行 hook 检查 deadline / budget，处理 steer、history 与 envelope，Gateway 发模型请求。模型生成 `skill.echo` 参数后，工具桥执行 Draft 2020-12 schema 和大小校验，再通过同一个 Bus 调用；工具不能绕过平台权限。[E09](evidence.md#e09) [E10](evidence.md#e10)
6. **输出与状态**：模型返回最终文本后，arm 输出 RunEvent / answer artifact / completed；Bridge 验证事件语法并由 state writer 记录 terminal，成功 run history 才进入后续轮次。Manager 写 assistant message，HTTP 返回 `kind / capability_id / task_id / payload`。[E04](evidence.md#e04) [E07](evidence.md#e07) [E08](evidence.md#e08) [E11](evidence.md#e11)

失败路径同样影响采用：权限 / 未声明依赖拒绝发生在工具执行前；标为可恢复的工具执行失败转成有界 `error` result 给模型，同一工具默认连续失败三次结束 run；provider 不可用、预算 / deadline、不可恢复失败走 typed terminal。本地 arm 抛出的人工暂停被映射为 `RuntimePauseUnsupported`，相关 orphan action 被清理。预算耗尽后的额外总结请求当前仍为 gap。[E08](evidence.md#e08) [E09](evidence.md#e09)

### 5.2 上下文到底如何保存和缩减

- 运行前读取同 tenant / conversation / capability 的已完成 run history，并做一次有 deadline 与字符上限的记忆 recall；失败 run 不作为下一轮成功历史重放。[E11](evidence.md#e11) [E13](evidence.md#e13)
- 每次模型请求重建 `ContextEnvelope`：instructions、episode 摘要、前序 history、当前任务输入、保留记录、已激活 Skill 的完整工具调用 / 返回对、近期 history。工具消息按配对规则修复。[E10](evidence.md#e10)
- 根据上一响应的 provider 实测 `(input tokens + output tokens) / model window` 决定压缩，默认阈值 0.80；只压缩模型已接受的历史前缀，保留当前输入与 Skill 指令。provider 拒绝超长上下文时，仅允许一次压缩重试。[E10](evidence.md#e10)
- `ContextCompactor` 是确定性规则摘要：收集有限的用户请求、结果、工具及引用，附来源 ID / hash；不是一次 LLM 语义总结。摘要丢失细节的程度、长期推理效果需要实测。[E10](evidence.md#e10)
- 窗口来源依次为 `AK_MODEL_WINDOW_TOKENS`、固定版本 pricing metadata 中的执行模型窗口、262144 的有限默认值。代理模型别名若无法匹配，应显式配置实际窗口；默认值不证明模型真的支持相应上下文。[E10](evidence.md#e10)

### 5.3 Skill 激活为什么是授权动作

本地目录或 MCP source 提供 `SKILL.md`，加载器将 frontmatter 与治理配置投影为 capability。正文及允许读取的 reference 都受固定内容 digest / 路径检查约束；读取 reference 不等于激活 Skill，列出的 scripts / assets 也不会自动执行。[E12](evidence.md#e12)

Agent 首次读取 Skill 主体成功后，先按 tenant / conversation / agent / skill / digest 记录 activation，记录成功才将其依赖工具加入可调用窗口。后续 run 读取 activation 时还要匹配与验证当前 digest；存储失败或内容变化不会静默扩大权限。完整主体作为 Skill 工具返回对留在 envelope 中，重复加载可返回 `already_loaded`。因此“看到工具名”“读到附属文件”和“获得工具权限”是三个不同状态。[E12](evidence.md#e12)

| 核心概念 | 含义与作用 | 证据 |
| --- | --- | --- |
| CapabilityManifest / Catalog | 能力身份、输入输出、transport、runtime、权限、副作用、依赖与 SLA 的声明及解析目录 | [E06](evidence.md#e06) |
| CapabilityCall / CallContext | 将一次执行与身份、deadline、task、correlation、幂等信息绑定 | [E06](evidence.md#e06) |
| Task / RequiredAction | 执行状态与暂停所需的人类动作；Conversation 负责承载交互和关联 marker | [E04](evidence.md#e04) [E15](evidence.md#e15) |
| AgentRuntime / RunEvent | 执行器 SPI 和状态 / artifact / tool / cost 等事件契约 | [E07](evidence.md#e07) |
| State ownership | kernel-owned runtime 由 Bridge 写状态；delegate-owned 由 Graph / A2A 执行器维护 | [E08](evidence.md#e08) |
| FoundationHandles | 向 Runtime 注入 Bus、context、LLM、clock，以及可选 steer / history / skills | [E07](evidence.md#e07) |
| Skill activation window | 记录本会话中某 Agent 已激活的内容版本，控制其依赖工具何时开放 | [E12](evidence.md#e12) |

## 6. 关键设计与取舍

| 设计 | 收益 | 代价 / 限制 | 成立条件与证据 |
| --- | --- | --- | --- |
| 声明式能力 + 统一 Bus | 业务实现、transport 与平台治理分离；嵌套工具共享权限 / 审计上下文 | Manifest 与 schema 维护成本；声明错误仍会造成错误授权或副作用分类 | 所有执行通过 Bus，业务如实声明；[E06](evidence.md#e06) [E09](evidence.md#e09) |
| 外部框架拥有 Agent 循环，Kernel 提供机制 | 可复用 PydanticAI 的模型和工具执行循环，把平台投入用于治理 | 版本耦合明显；text 输出、暂停、事件流的限制跟随本地适配实现 | 接受当前 arm 能力或实现新 runtime 并跑 conformance；[E07](evidence.md#e07) [E08](evidence.md#e08) [E20](evidence.md#e20) |
| State ownership 显式区分 | 避免框架和平台同时写 terminal；不同 paradigm 可明确谁负责暂停与结果 | 接入者不能把“同一个 SPI”当“相同持久化语义” | observer / delegate 均兑现状态约定；[E08](evidence.md#e08) |
| usage 驱动压缩，保留不可压缩材料 | 不依据猜测 token 数主动删消息；Skill 指令和当前任务不会被摘要覆盖 | 必须有可信 usage 和真实窗口；规则摘要可能损失信息，不可压缩部分可能挤满窗口 | 针对实际模型与长会话做回归；[E10](evidence.md#e10) |
| Skill 正文完整保留 + activation 先持久化 | 内容版本和工具权限可追溯，跨 run 不因重新加载任意扩权 | 引入存储依赖与上下文开销；只读指令包路径不承担脚本执行 | Skill 内容可验证、activation store 可用；[E12](evidence.md#e12) |
| MCP 每调用 session + pinned schema | 降低长期 session / AnyIO scope 生命周期复杂性，防止工具 schema 漂移 | 握手开销；子进程 teardown 必须有界且真正回收 | 挂载前审查 pin，复核清理失败；[E17](evidence.md#e17) [E22](evidence.md#e22) |
| 启动时取消遗留执行并释放会话 | 用户不会持续困在失去进程 owner 的任务上，可明确重新发起 | 放弃原任务自动续跑，已执行外部写仍须补偿 / 去重；共享 DB 多实例需单独设计 | 适用于可取消后重发的任务模式；[E18](evidence.md#e18) [E19](evidence.md#e19) |
| 四包发布 + import contracts | 契约可独立给插件作者；运行与后端边界可由 CI 检查 | 四包同步升级，完整 Kernel 仍带两个后端包；边界检查不能替代运行验证 | 消费者按 tag / wheel 锁定一致版本；[E02](evidence.md#e02) [E22](evidence.md#e22) |

## 7. 适用与不适用场景

| 场景 / 需求 | 适配判断 | 理由 | 前提 / 需补齐的能力 |
| --- | --- | --- | --- |
| 企业垂直 Agent 统一接入平台 | 适合做底座试点 | Bus、身份上下文、能力注册、A2A / MCP 与审计可复用 | 宿主认证、业务契约与副作用策略、真实系统回归 |
| Python 应用内嵌一个可治理的工具 Agent | 适合 | wheel 消费、PydanticAI arm 与声明式工具具备实际实现 | 接受 text 输出与当前暂停边界；提供 native gateway |
| 确定性步骤 + 人工批准 / 澄清 | 有条件适合 | Graph 原生 checkpoint / RequiredAction / resume | 使用该运行模式；验证审批失败窗口与重启后的人工处理 |
| 组织已有 A2A Agent 的协作 | 有条件适合 | SDK wire adapter、任务和输入动作映射存在 | 外部身份 / metadata、超时 / 幂等 / 取消 / 错误映射逐个互通 |
| Skill 指令控制工具授权 | 适合借鉴或采用 | activation 与 digest / dependency window 绑定 | 接受指令读取模式；实际插件代码按可信代码管理 |
| 长会话和高成本模型调用 | 值得验证 | measured usage、有限预算、history、压缩与大结果 offload | 测量实际模型的 usage 完整性、摘要损失和引用寿命 |
| 任务必须跨崩溃无损续跑、自动重放审批 | 当前不满足该保证 | 启动收敛取消遗留执行；outbox / compensation 仍为 deferred | 需要独立持久调度与明确的恢复 / 业务补偿方案 |
| 并行 DAG / 大量分支汇合 | 当前 Graph 路径不适合直接承担 | `_select_next_node` 每次要求唯一后继；未发现原生 fan-out / fan-in 实现 | 更换执行器或二次开发；不是加几条 graph edge 就能获得 |
| 面向公众的完整聊天产品 / 不可信插件市场 | 不能直接视作完成品 | 默认 header identity、同进程插件、演示 UI、生产安全与产品功能未验收 | 宿主产品、认证、权限隔离、插件执行隔离及运营能力 |
| 多副本高可用、断线后完整事件重播、实时 token 输出 | 未确认或当前路径有缺口 | live state / events 为进程内；token streaming 明确未实现 | 多实例租约与路由方案、持久事件通道、流式模型适配与实测 |

场景判断是本报告的分析推断，依据见 [E02–E23](evidence.md)。没有把未检索到的实现扩大为所有未来版本或自定义 runtime 都不支持。

## 8. 优点、局限与成熟度

工程成熟度的积极信号较强：包边界、类型 / lint / import gates、真实 Postgres 存储断言、Runtime conformance 和安装 wheel 的启动检查均已形成。v0.1.20 发布流水线成功，完整串行测试为 **4016 passed、2 skipped、35 deselected、3 xfailed**，随后四包构建、安装与 wheel gate 成功。这里的通过是上游 CI 结果，未等同于本地或生产验证。[E22](evidence.md#e22)

同一 commit 的另一次并行 CI 为 **1 failed、4015 passed、2 skipped、3 xfailed**，失败集中在 `test_stubborn_child_is_reaped_inside_the_tightened_ceiling`：stdio 子进程没有在测试要求的收尾窗口内退出。同 commit 还有一次并行 CI 全通过；这些结果支持“该边界需要稳定性复核”，不足以判定整个项目不可运行，也不足以忽略该失败。[E22](evidence.md#e22)

| 评价 | 具体事实 | 对采用的影响 |
| --- | --- | --- |
| 契约与治理设计完整度较好 | manager / bus / core / backend 有源码及 import contracts；治理进入实际调用路径 | 适合复用公共底座，但必须保留对业务 handler 的验证 |
| 上下文与 Skill 设计有针对性 | measured usage、accepted prefix、完整 Skill body、digest、activation commit-before-grant | 值得直接借鉴，效果与开销仍需长会话实验 |
| 集成实现已落地 | PydanticAI、Graph、A2A SDK、MCP transport、四包发布 | 是可验证的工程实现；不同路径的能力要逐条验收 |
| 恢复语义较保守且明确 | 重启取消 orphan、write-once 双层责任、durable approval 仍 deferred | 更适合可取消 / 重发业务；强恢复需求应先补设计 |
| Manager 协调复杂度高 | `service.py` 约五千行，集中处理路由、审批、恢复、队列、typed failure 与事件投影 | import 隔离有帮助，但维护成本不能只按包名判断；需关注状态组合回归 |
| 资料有版本漂移 | README 阶段标题、部分安装版本及目录示意滞后；external Skill deferred 条目不能代表当前指令 Skill 实现 | 阅读以固定 commit 的直接实现及较新专题文档为准 |
| 生产成熟度仍未确认 | 本轮未观察部署、真实 LLM / 远端 Agent / MCP server、业务数据库或压力测试 | 先做受控试点，再决定是否作为生产公共运行层 |
| 非公开许可项目 | 私有仓库、Proprietary metadata，缺少公开授权依据 | 内部授权范围内研究 / 使用；对外分发或第三方采用需确认许可 |

维护信号按 2026-10-12 查询：仓库创建于 2026-09-11，main 最新研究 commit 为 2026-10-09 的 v0.1.20 release merge；近期有连续版本发布。仓库创建时间不代表代码设计历史长度，私有仓库的 stars / forks 也不适合用于衡量采用规模。真实使用人数、维护 SLA、对消费者的兼容承诺及性能数据未确认。[E01](evidence.md#e01) [E22](evidence.md#e22)

## 9. 上手路径与验证情况

### 最小上手路径（说明性步骤，本轮未启动）

1. **先选消费方式**：仅编写业务 capability / 插件时依赖 `imh_kernel_core`；需要本地 runner / HTTP server 时安装同版本四包，并按 gateway 选择 `imh_kernel[openai]` 或宿主 native 安装方式。采用 v0.1.20 release wheel / 固定源码 tag，不照抄 README 中旧版本示例。[E02](evidence.md#e02)
2. **准备环境**：Python ≥3.12，研究版本的开发工具为 uv 0.12.13。源码开发按官方 `uv sync --extra dev --extra otel --extra postgres` 组装依赖；运行存储测试需 PostgreSQL 17 + pgvector。当前本机 uv 0.9.15 与项目 pin 不符，本轮未升级。[E02](evidence.md#e02) [E22](evidence.md#e22)
3. **先跑确定性验收**：官方提供 `tests/test_demo_pydantic_e2e_kernel.py`、`tests/test_demo_approval_gate.py`、`tests/test_workspace_dists.py` 与 wheel boot gate；分别检验完整组装、人工输入和消费者安装边界。真实 LLM 测试是单独层次。[E24](evidence.md#e24)
4. **配置最小能力集**：通过 `AK_BUNDLE` / `AK_CAPABILITY_ALLOWLIST` 明确选择。demo Agent 的 dependencies 包含 `skill.echo` / `skill.tool_result_read`，并启用 `AK_RUNTIME_DISPATCH=1`；显式 ops 探针还需 `AK_OPS_ENDPOINT=1`。普通聊天另需有效 entrypoint / tenant 匹配。[E03](evidence.md#e03) [E24](evidence.md#e24)
5. **选择状态和记忆后端**：演示可显式 `AK_STORE_BACKEND=memory`；Postgres 默认状态需 `AK_DB_DSN`、driver 与 Flyway 迁移。记忆默认 memory，若需持久记忆另设 `AK_MEMORY_BACKEND=postgres`。模型用部署配置提供，不在报告中写凭据。[E03](evidence.md#e03) [E13](evidence.md#e13)
6. **宿主接入后验收**：创建 conversation，再通过消息或显式能力调用检查 task terminal、audit、history、工具权限与失败结果。Graph 另测 approve / resume；真实 LLM、A2A、MCP 另测各自链路。生产需替换默认 header identity 或置于可靠的可信网关后。[E03](evidence.md#e03) [E15](evidence.md#e15) [E16](evidence.md#e16) [E17](evidence.md#e17)

本机如果执行上述步骤，端口与本地服务应由工作区约定的 WTE 管理；本轮没有分配端口、安装依赖、启动数据库 / server 或调用付费模型。官方固定测试端口示例不是本机执行授权。

### 验证记录

| 验证层 | 方法 / 实际结果 | 能支持什么 | 不能支持什么 |
| --- | --- | --- | --- |
| 来源与版本 | 独立浅克隆，固定完整 commit；main / v0.1.20 一致，源码目录 clean | 源码及报告可追溯 | 不代表 dev 或未来版本 |
| 源码路径 | HTTP → Manager → Bus → Bridge → PydanticAI → gateway / echo → state / response；补核 Skill、Graph、A2A、MCP、恢复、写去重 | 实现和调用者相互对应，主要边界有直接依据 | 不能确认真实端到端质量 / 性能 |
| 本地语法 | Python 3.14.6 解析 542 个 Python 文件，0 语法错误 | 当前解释器可解析语法 | 非 import、类型、兼容性或 pytest 通过 |
| 本地 provider 边界脚本 | check 12 个 runtime 实现文件，无禁止的 provider / model / MCP imports；selftest 8 个 fixtures 通过 | 静态门禁本身及限定范围的 import 检查通过 | 非全仓库全部动态导入或安全验收 |
| 包 metadata | 4 个 TOML：0.1.20、Python ≥3.12、Proprietary | 四包声明一致 | 未在本机构建 / 安装 wheel |
| 上游同 commit CI | 发布 full gate 与 wheel gate 通过；1 次并行测试全通过，1 次 MCP 清理失败 | 较强工程门禁信号及一个具体待复核边界 | 非本地重现，也不是生产可用保证 |
| 图表与报告 | 结构自检、离屏渲染、文字 / 几何核对及链接 / 清单检查；详见验证记录 | 产物可读与引用一致 | 不替代架构运行实测 |

机器可读证据：[本地检查](assets/source-validation.json) · [GitHub / CI 摘要](assets/github-snapshot.json)。环境、步骤和具体结果见[完整验证记录](validation.md)。

## 10. 研究结论与可借鉴点

本次建议是把 imh-kernel 作为企业 Agent 公共底座的试点候选，在明确的业务范围内验证，尤其适合多能力治理与 Python 业务集成。要先决定每类业务采用本地循环、Graph 还是远端 A2A，再逐条确认权限、暂停、幂等、状态与恢复语义。

最可复用的设计是能力声明贯通授权与执行、Runtime 的状态 ownership、usage / accepted-prefix 上下文策略，以及 activation commit-before-grant 的 Skill 工具窗口。单独借鉴这些机制也有价值；不必为使用某一个机制同时接受全部部署和运行假设。

会改变采用结论的关键未决问题：

- MCP stdio 清理失败能否稳定复现，是否影响长期运行的进程资源；用同版本并行测试和多轮真实 stdio 调用复核。
- 长会话中摘要与完整 Skill 保留是否仍维持任务质量和可控窗口；用真实模型、明确窗口、混合大结果 / 多 Skill 数据集测量。
- 业务审批与外部写在“执行成功但返回丢失”“批准已落库但 resume 未完成”时如何补偿；必须联合业务系统做故障注入。
- 多实例共享 Postgres 时，启动 reconciliation、会话排队、steer 和事件重播是否满足业务要求；需先核对 owner / lease / routing 设计再做并发验证。
- 消费者升级、插件可信边界、许可和维护责任由谁承担；需补齐内部发布与运营约定。

如果业务硬性要求跨崩溃无损续跑、复杂并行 DAG、实时 token 输出或不可信插件隔离，当前核对路径不足以直接满足这些要求；这些反例构成本次推荐边界。

## 参考资料与相关产物

- [固定源码证据与检索范围](evidence.md)
- [验证记录、CI 结果及未执行项](validation.md)
- [架构图](assets/architecture.html) · [核心调用时序图](assets/core-flow.html)
- [源码与包检查摘要](assets/source-validation.json) · [GitHub 元数据与有界 CI 摘要](assets/github-snapshot.json)
- [研究总索引](../INDEX.md) · [研究流程 v0.2](../../.agents/references/research-workflow.md)
