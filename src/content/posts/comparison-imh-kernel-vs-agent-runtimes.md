---
title: "imh-kernel、Codex、Pi、nanobot：执行内核与企业 Agent 底座深度比较"
pubDatetime: 2026-10-12T17:23:04+08:00
description: "imh-kernel 最有价值的部分，是把业务能力调用、身份、依赖、策略、任务状态和 Skill 授权连起来。Codex 的重心是受控的编码执行；Pi 把模型接口、循环与编码宿主拆成可组合的层；nanobot 把这些机制装成可长期运行的个人助手网关。四者的模型工具循环有重叠，默认宿主承担的责任差别很"
tags: ["comparison"]
---

# imh-kernel、Codex、Pi、nanobot：执行内核与企业 Agent 底座深度比较

imh-kernel 最有价值的部分，是把业务能力调用、身份、依赖、策略、任务状态和 Skill 授权连起来。Codex 的重心是受控的编码执行；Pi 把模型接口、循环与编码宿主拆成可组合的层；nanobot 把这些机制装成可长期运行的个人助手网关。四者的模型工具循环有重叠，默认宿主承担的责任差别很大。[I01–I03](evidence.md#i01) · [C01–C03](evidence.md#c01) · [P01–P02](evidence.md#p01) · [N01–N02](evidence.md#n01)

如果目标是 IndustrialMind 的企业业务 Agent，imh-kernel 值得作为公共契约和治理底座继续建设；如果目标是直接获得仓库编码助手，Codex 的执行、进程和审批链路更贴近需求；要自主控制 TypeScript 循环及扩展，Pi 更合适；要多渠道个人助手、定时触发与文件记忆，nanobot 的现成宿主最省装配工作。以上是按源码机制作出的场景判断，没有统一模型的效果或成本实测。

三处差异尤其会改变选择：imh 的 Skill 正文读取能进入持久的依赖授权协议，但这不形成 OS 隔离；imh 的 Graph / A2A 可以等待人工输入，当前 PydanticAI arm 不能以同样方式暂停；Pi 的实验性 durable 模块具备实际任务恢复逻辑，而 imh 启动恢复主要清理遗留任务。不能把“都有 Skills、审批和持久化”理解成同一能力。[I04](evidence.md#i04) · [I07–I09](evidence.md#i07) · [P07](evidence.md#p07)

本次 imh-kernel 是私有内部项目，发布包声明 Proprietary；另外三个项目分别采用 Apache-2.0 / MIT / MIT。此报告比较内部底座与开源候选，不将 imh 的可见源码等同于开源许可。[I10](evidence.md#i10) · [C01](evidence.md#c01) · [P01](evidence.md#p01) · [N01](evidence.md#n01)

## 1. 比较目标与口径

研究日期：2026-10-12。决策问题是：自建企业业务 Agent 时，哪些责任值得由 imh-kernel 统一承担，哪些可以复用现成执行器；若直接选用一个产品，各候选更适合什么场景。

用户未指定预算、编程语言、部署平台或必须采用开源许可。报告分别检查企业身份与业务权限、任意代码隔离、后台任务恢复、渠道与交互、扩展自主权等条件；这些条件是场景约束，不是替用户设定的统一硬要求。

候选关系是部分重叠且可互补：Pi 的 agent-core 与 imh runtime 的循环层比较接近；Codex 与 Pi coding-agent 更接近编码宿主的同层替代；nanobot 是个人助手应用宿主；imh 在循环之外增加跨业务能力的公共契约。组合方案属于架构推断，本次没有核实现成的 imh → Codex / Pi 生产适配器。

| 候选 | 固定版本与提交日期（UTC） | 本次产品范围 | 单项目研究 |
| --- | --- | --- | --- |
| imh-kernel | v0.1.20；`fa5f245574884d08ceaeb79f368cc068f121791f`；2026-10-09 | Core / Kernel、两个 Postgres 后端、Manager / Bus、PydanticAI / Graph / A2A、Skill / MCP | [报告](../../research/IndustrialMind-Dev--imh-kernel/README.md) |
| Codex | `82e70121f86bc1f6fea7f2bb7bbc169d259b3c6b`；2026-10-08 | 公开 CLI、Rust core、app-server、TypeScript SDK；不覆盖全部桌面 / 云端实现 | [报告](../../research/openai--codex/README.md) · [上下文专题](../../research/openai--codex/context-and-automations.md) |
| Pi | `1cedd32724abfcb0915f76cc61b6827e2c16dbad`；2026-10-07 | pi-ai、agent-core、coding-agent；durable 单独标为实验模块 | [报告](../../research/earendil-works--pi/README.md) |
| nanobot | `5c71b87a3ff5dca6f8467799dcb6427254fc7df3`；2026-10-08 | Gateway、channels / bus、AgentLoop / runner、context、memory、tools、subagent | [报告](../../research/HKUDS--nanobot/README.md) |

这些是本次固定研究快照，提交日期相近；不是“最新版本”的声明。三份既有公开项目研究复核后补查关键实现，四者关键机制均回到固定版本源码及调用者。证据按官方声明、源码核对、实际检查和分析推断区分，详见[证据](evidence.md)与[验证记录](validation.md)。

## 2. 定位、问题与覆盖范围

| 共同问题 | imh-kernel | Codex | Pi | nanobot |
| --- | --- | --- | --- | --- |
| 默认服务谁 | 构建企业业务 Agent 的平台 / 应用开发者 | 在工作目录中完成代码任务的人或编码宿主 | 构建或定制 Agent 的开发者；标准宿主为编码助手 | 使用多渠道、定时与文件记忆的个人助手用户 |
| 优先统一什么 | Capability、调用身份、依赖、策略和任务状态 | Thread / turn、工具执行、审批、环境与编码状态 | 模型消息、循环、宿主 session 和扩展接口的组合 | 渠道消息、会话、工具、记忆和后台触发 |
| 默认向宿主暴露 | Manager / Bus / runtime 契约和业务结果 | CLI / app-server 事件、进程会话及 SDK | Agent / AgentSession、events、tools、extensions | Gateway、消息总线和应用配置 |
| 独有范围 | 多租户能力可见性、Skill 依赖授权、Graph / A2A 等统一入口 | 编码进程执行及 OS 权限 / 审批链路 | TS 分层 SDK、可替换上下文和工具 hooks、分支会话 | 个人助手渠道、cron / heartbeat 与共享 runner |
| 证据 | [I01–I04](evidence.md#i01) | [C01–C03、C07](evidence.md#c01) | [P01–P03、P05](evidence.md#p01) | [N01–N04](evidence.md#n01) |

共同覆盖的是“宿主提供上下文和工具 → 模型请求 → 执行工具 → 返回结果 → 继续或结束”。企业 IAM、部署、隔离、任务调度和副作用补偿属于循环之外的责任，不能因为某项目提供 loop 就认为这些责任已经完成。

## 3. 架构与核心流程差异

两张图采用相同的四组功能：入口宿主、循环与上下文、工具执行、状态记录。图中的组件组不代表独立部署单元，工具返回与次级写入为可读性省略。

- [imh-kernel 与 Codex 架构对照](assets/imh-codex-architecture.html)：统一业务调用与受控编码执行的差别。
- [Pi 与 nanobot 架构对照](assets/pi-nanobot-architecture.html)：可装配层与现成个人助手宿主的差别。

GitHub 可直接阅读的等价概览：

```mermaid
flowchart LR
  subgraph I[imh-kernel]
    IH[Manager / Capability Bus] --> IL[Runtime Bridge / PydanticAI]
    IL --> IT[依赖窗口 / Bus / transport]
    IL --> IS[任务 / history / Skill activation]
  end
  subgraph C[Codex]
    CH[CLI / app-server] --> CL[Thread / Turn / World state]
    CL --> CT[Tool runtime / approval / sandbox]
    CL --> CS[Rollout / retained host context]
  end
  subgraph P[Pi]
    PH[Coding AgentSession] --> PL[agent-core / pi-ai]
    PL --> PT[工具 registry / extensions]
    PL --> PS[JSONL 分支 / compaction]
  end
  subgraph N[nanobot]
    NH[Channels / bus / AgentLoop] --> NL[共享 runner / provider]
    NL --> NT[Tool registry / MCP / subagent]
    NL --> NS[Session checkpoint / file memory]
  end
```

| 架构维度 | imh-kernel | Codex | Pi | nanobot | 对企业采用的影响 |
| --- | --- | --- | --- | --- | --- |
| 核心抽象 | CapabilitySpec、CallContext、Task、RequiredAction、Runtime SPI | Thread、Turn、ResponseItem、ToolCallRuntime | AgentMessage、AgentTool、Agent；宿主再加 AgentSession | InboundMessage、Session、AgentRunSpec、ToolRegistry | imh 抽象业务调用；后三者需明确业务身份与任务映射 |
| 循环由谁控制 | Bridge 分派，PydanticAI framework 执行循环；Graph / A2A 另有 owner | core turn 驱动模型响应及工具 follow-up | agent-core loop；coding-agent 装配资源与 hooks | 共享 runner；AgentLoop / subagent / 后台功能装配规格 | 定制循环时，Pi 直接；imh 要遵守 SPI / ownership；Codex 定制成本涉及 Rust core 或进程协议 |
| 工具是怎样接入的 | 声明依赖，经桥接器回到 Bus 和 transport | 工具 router → runtime → orchestrator / handler | 宿主注册工具，extensions 改写或拦截 | Loader / registry 按能力与配置装配 | imh 提供统一业务治理点；灵活注册不能自动替代该治理点 |
| 状态如何分层 | 公共任务状态、成功 run history、Skill activation 与 memory 分离 | 对话历史、retained host context、world state、rollout 分离 | core 内存状态；coding JSONL 分支；durable 为另一运行面 | 会话历史、summary、runtime checkpoint、文件 memory 分离 | 四者都不宜简化成一个 messages 数组；状态键的含义必须映射 |
| 模型适配 | Kernel Gateway 接 PydanticAI arm，要求特定 model face | provider / wire API 接 core，兼容端需核对协议和功能 | pi-ai 模型接口与消息转换独立成层 | provider 接 shared runner，保留 provider-owned conversation state | “能替换地址”不能证明 streaming、usage、compaction 与工具契约均兼容 |
| 部署形态 | Python 嵌入或 API；PG 状态与 memory 后端独立选择 | 本地 CLI / 子进程或 app-server；SDK 启动 binary | Node / TS 库、CLI 或宿主集成 | Python Gateway / CLI 与文件工作区 | imh 引入 catalog / policy / stores 运维；Pi 引入宿主装配；Codex / nano 有既定应用路径 |
| 证据 | [I01–I03、I06–I07](evidence.md#i01) | [C01–C04、C07–C08](evidence.md#c01) | [P01–P02、P05、P07](evidence.md#p01) | [N01–N03、N05–N06](evidence.md#n01) | |

四条已经核对的真实实现路径，以及其写状态、调用工具和返回结果的位置，见[机制专题 §1](mechanisms.md#1-四条执行路径)。本次没有执行真实模型；这些是直接实现及其调用链，不是演示推测。

## 4. 核心能力对照

“原生”只表示固定版本有直接实现；“配置”表示必须选择或启用；“扩展”表示宿主需要编写代码；“实验”和“deferred”保留原状态。空白需求不按不支持处理。

| 共同需求 | imh-kernel | Codex | Pi | nanobot | 决定性区别 |
| --- | --- | --- | --- | --- | --- |
| 业务身份与能力授权 | 原生 tenant / user / roles 可见性、依赖与 policy；身份可信性由宿主保证 [I01、I03](evidence.md#i01) | 原生执行权限；企业业务角色需宿主映射 [C03](evidence.md#c03) | 工具 allowlist / exclusions 原生；业务身份需宿主扩展 [P03](evidence.md#p03) | 配置工具与访问规则；企业 tenant policy 需应用扩展 [N07–N08](evidence.md#n07) | 业务授权、工具暴露和 OS 权限是三个层次 |
| Skills | 原生内容校验、digest、activation 提交后开放声明依赖 [I04](evidence.md#i04) | 原生目录、显式 / 按需正文及扩展生命周期 [C05](evidence.md#c05) | 原生目录、显式正文；工具激活有独立 session 控制 [P03](evidence.md#p03) | 原生 always / 按需 / mention 路径 [N04](evidence.md#n04) | imh 把内容加载和依赖授权绑定，其他三者的内建 Skill 路径不是同一协议 |
| 项目与上下文装配 | canonical envelope：指令、episodes、history、任务输入、retained materials [I05](evidence.md#i05) | world-state snapshot / diff、AGENTS、工具、扩展和宿主事实 [C04–C05](evidence.md#c04) | transformContext / convertToLlm；coding 宿主资源与 system sections [P01–P04](evidence.md#p01) | identity / bootstrap / MEMORY / skills、summary、历史与 provider state [N03–N04](evidence.md#n03) | Codex 专注变化中的编码环境；Pi 提供组合点；imh 固化业务运行材料 |
| 长对话压缩 | 原生 usage 驱动、accepted prefix 规则压缩；当前输入与 Skill body 保留 [I05](evidence.md#i05) | 原生客户端模型摘要 / Remote V2 等条件路径，重建 world state [C04](evidence.md#c04) | 原生 usage + 估算、合法边界、模型摘要、扩展 hooks [P04](evidence.md#p04) | 原生 usage / 估算、accepted prefix 摘要、条件式 provider compaction [N03](evidence.md#n03) | 都有治理；规则压缩可预测，但不能证明语义保留更好 |
| 长期记忆 | memory 契约与 scoped recall / capture 原生；backend 独立配置 [I06](evidence.md#i06) | 原生流水线受来源与开关控制，此快照默认 off [C08](evidence.md#c08) | 标准 coding 路径以会话 / 资源为主；业务 memory 可扩展 [P03–P05](evidence.md#p03) | 原生文件 MEMORY 与应用记忆流程 [N04](evidence.md#n04) | 原始会话、模型 summary、长期 memory 不可混算 |
| 人工审批 / 等待 | Manager 入口审批；Graph / A2A waiting；PydanticAI kernel-owned pause 明确拒绝 [I07、I09](evidence.md#i07) | 原生工具审批参与实际执行准入；不等于业务流程暂停协议 [C03](evidence.md#c03) | project trust 控制加载，tool hooks 可扩展；不默认逐调用询问 [P06](evidence.md#p06) | 应用访问配置 / hooks 与 runner checkpoint；本次未确认同等业务 RequiredAction 协议 [N02、N07](evidence.md#n02) | 审批对象不同，需比较批准后谁继续执行 |
| 任意代码隔离 | 内建业务 gate；可信 Python 插件同进程；OS 隔离需部署补齐 [I09](evidence.md#i09) | 原生权限 / sandbox / 审批链；有效范围由配置与平台决定 [C03](evidence.md#c03) | 标准宿主按当前用户权限；容器 / VM / 工具隔离由部署选择 [P06](evidence.md#p06) | 配置 bwrap / Seatbelt 包装命令，默认空；不是整个 Gateway 隔离 [N07](evidence.md#n07) | 不能把 imh 依赖授权或 Pi trust 当作 sandbox，也不能说 nano 没有 OS sandbox |
| 会话恢复 | 原生完成 run history；启动 reconciler 清理遗留，非自动续跑 [I06、I08](evidence.md#i06) | 原生 rollout 重建历史及宿主状态 [C06](evidence.md#c06) | 普通 JSONL 分支恢复；实验 durable 另有任务重启 [P05、P07](evidence.md#p05) | 原生 checkpoint 恢复已完成结果，pending 标 interrupted [N05](evidence.md#n05) | “恢复会话”“继续待审批节点”“崩溃后重启工具”是不同能力 |
| 外部写入防重复 | 原生 write-once key / 成功重放；业务端必须落实幂等 [I08](evidence.md#i08) | 本次路径不提供通用业务 exactly-once；调用服务另有责任 [C03、C06](evidence.md#c03) | durable 执行前 intent，双重 replay-safe 才重试；unsafe 标失败 [P07](evidence.md#p07) | pending 工具不自动重执行，减少不明副作用重放 [N05](evidence.md#n05) | 无一能仅凭保存记录保证任意外部系统恰好一次 |
| 工具并发 | spec max_parallel 仅接受当前受限值，实际 framework 可并发 [I03](evidence.md#i03) | parallel read lock / exclusive write lock [C02](evidence.md#c02) | 任一 sequential 工具使本批次串行 [P02](evidence.md#p02) | 连续 safe 调用成组，unsafe 调用为屏障 [N06](evidence.md#n06) | 并发策略有显著差别；声明安全仍需作者负责 |
| 子代理 / 工作流 | 声明依赖的 Agent 调用、深度约束；顺序 Graph；A2A 远端委托 [I03、I07](evidence.md#i03) | 原生子会话与配置继承 / 过滤，不自动创建 worktree [C07](evidence.md#c07) | core / coding 以扩展组合；durable 还有 owned child tasks [P01、P07](evidence.md#p01) | 原生独立 prompt / session 子代理并复用 runner [N06](evidence.md#n06) | 多 Agent 不等于分布式调度、文件隔离或业务协作协议 |
| MCP | 原生 enablement / schema pin / reconcile / transport；调用 session 有界清理 [I10](evidence.md#i10) | 原生发现、延迟工具及执行策略 [C05](evidence.md#c05) | 原生内建 extension、搜索与 codemode / deferred 等暴露模式 [P08](evidence.md#p08) | 原生服务连接、工具过滤、registry [N08](evidence.md#n08) | 四者均有路径；imh 重契约基线，其他候选更偏运行时集成 |
| 实时输出 | PydanticAI 当前 arm 缓存 step events，Gateway request_stream 拒绝；其他 arm 单独看 [I02](evidence.md#i02) | 原生响应事件流；完成工具 item 后执行 [C02](evidence.md#c02) | 原生 provider stream → loop event / 宿主 [P02](evidence.md#p02) | streaming hooks 传 provider delta，渠道表现取决于 adapter [N02](evidence.md#n02) | 有 async event 接口不能证明 token / step 实时可见 |
| 大结果与输出约束 | 默认 20,000 字符以上 offload / 引用回读；默认引用进程内；PydanticAI arm 只接受 text 输出 [I02–I03、I06](evidence.md#i02) | 工具入历史可预算截断，进程输出另有生命周期 [C03、C06](evidence.md#c03) | 工具结果及扩展可加工，compaction 有消息边界；durable 有 output limits [P04、P07](evidence.md#p04) | runner / context governor 规范化与限额，exec session 单独管理 [N02–N03、N07](evidence.md#n02) | 引用、裁剪、摘要、最终输出类型应分别验收 |
| 运行预算 | provider usage TokenLedger、deadline、budget typed stop / overflow retry [I05](evidence.md#i05) | 上下文与工具预算、执行约束；不等于企业计费账本 [C03–C04、C06](evidence.md#c03) | 预算策略可由 hooks / 宿主追加，已有 compaction 保留预算 [P02、P04](evidence.md#p02) | max_iterations 及 context budget；上限后可无工具整理回答 [N02–N03](evidence.md#n02) | Token、时间、工具次数、费用和成功验收是不同指标 |
| 后台个人助手 | 业务 Agent 服务入口；渠道 / cron 属宿主集成范围 [I01](evidence.md#i01) | 本次公开 runtime 有宿主入口；不据此否认桌面自动化产品 | 可由宿主 / 扩展集成 [P01](evidence.md#p01) | 原生 gateway、channels、cron / heartbeat [N01](evidence.md#n01) | 个人助手部署不能只比较 loop；Codex 专有产品不计入公开仓库能力缺口 |

深入拆解见[机制专题](mechanisms.md)：执行路径；Skill 与权限；上下文与记忆；审批、恢复及副作用；并发、事件与预算。

## 5. 优缺点、成本与成熟度

| 候选 | 具体收益 | 具体局限 | 采用与维护成本 |
| --- | --- | --- | --- |
| imh-kernel | 业务能力调用可集中检查依赖、身份和策略；Skill 的 digest / activation 可追溯；公共 store / runtime 契约便于多个业务 Agent 共用 [I01–I05](evidence.md#i01) | 不提供默认 OS 隔离；PydanticAI waiting、实时 streaming、非 text 输出受限；boot 不自动续跑，审批 outbox deferred，大结果引用默认非持久 [I02、I06–I09](evidence.md#i02) | Python ≥3.12；需维护 catalog、policy、可信身份、PG / memory、模型接口、业务 handlers。优点随统一接入数量增加；少量简单 Agent 可能承担过多治理装配 |
| Codex | 编码执行需要的审批、sandbox、PTY / exec session、状态重建在同一调用链；直接作为 coding worker 可减少自建执行管理 [C02–C04、C06](evidence.md#c02) | 公开 runtime 与专有宿主边界复杂；企业 tenant / action / business artifact 仍需 adapter；SDK 是进程封装，深改 core 涉及 Rust；外部写操作恢复另行设计 [C01、C03、C06–C08](evidence.md#c01) | 优先走 CLI / app-server 协议；自维护 fork 的适配成本取决于改动位置。需验证选定模型接口与实际平台隔离，不根据 base URL 推定兼容 |
| Pi | 模型、循环、coding 宿主分层清楚，TS 工具 / context hooks 容易组合；JSONL 分支可观察；MCP 已实装；durable 为任务恢复提供独立参考 [P01–P05、P07–P08](evidence.md#p01) | 标准宿主不是 OS 安全边界；业务 IAM / policy / memory 需要装配；durable 实验且单 owner，不能外推到默认 CLI 或高可用集群 [P06–P07](evidence.md#p06) | Node ≥22.19 的快照环境；自由度高，也把身份、隔离、工具准入与业务状态责任留给宿主。采用 durable 要单独接受 API 演进及存储约束 |
| nanobot | 渠道、记忆、定时与共享 runner 已组成应用；上下文压缩、provider state、流式和工具 checkpoint 均有实现；支持配置命令 sandbox [N01–N07](evidence.md#n01) | 默认 workspace restriction off、exec sandbox 空；应用 session key 不等于企业租户；pending 工具恢复不是继续执行；插件 / 远端 MCP 有独立边界 [N05、N07–N08](evidence.md#n05) | Python ≥3.11；作为个人助手装配成本低。进入企业多人场景要补可信身份、存储与部署隔离、业务权限和任务契约 |

此处的维护成本是结构推断，没有人员工时测量。源码行数、测试数量或发布频率不能直接证明四者的可靠性排名。imh 的既有研究记录了同一 commit 的 main / tag CI 成功与 dev 上一个 stubborn-child 清理用例失败；本次没有为其他项目执行同等完整 CI，所以不作横向测试分数比较。[验证记录](validation.md)

若必须采用开源许可，imh 的 Proprietary 声明会成为选型前提；若要求运行不可信代码，四者都必须核对真实部署边界，imh 的业务 gate 与 Pi 的 project trust 本身不能满足该条件。即使 Codex 或 nanobot 有 sandbox 实现，也需检查是否启用、平台适配及实际工具覆盖。

## 6. 场景选择矩阵

| 场景与关键约束 | 更适合的候选 / 组合 | 决定性理由 | 采用前提与未知项 |
| --- | --- | --- | --- |
| IndustrialMind 多个业务 Agent 统一能力、租户、审计和策略 | imh-kernel 作为业务底座 | Bus / manifest / Runtime SPI / Skill activation 提供共同治理位置 [I01–I05](evidence.md#i01) | 宿主认证可信、handlers 坚持幂等和权限；接受当前暂停 / streaming / 恢复边界 |
| 直接处理代码仓库、命令进程和执行审批 | Codex；Pi coding-agent 为另一选项 | Codex 有执行准入与进程管理；Pi 可组合工具 / context，按定制程度选择 [C03、P01–P03](evidence.md#c03) | Codex 核对实际模型 / 协议；Pi 由部署补隔离；二者均不能把子会话等同 worktree |
| 从头控制 TS Agent 的模型消息、工具和 UI | Pi agent-core / pi-ai + 自建宿主 | loop 与 provider 层独立、hooks 明确，不要求复制完整 coding app [P01–P02](evidence.md#p01) | 业务身份、存储、隔离和审批由宿主承担；不要把 coding 工具归给 core |
| 私人多渠道助手、文件 memory、定时触发 | nanobot | Gateway 已装配 channels / cron / heartbeat / runner [N01–N04](evidence.md#n01) | 明确 workspace / sandbox / MCP 权限；验证选定渠道的 streaming 与持久化 |
| Python 业务流程中等待人工审批后继续 | imh Graph / A2A | 有 RequiredAction、节点 / 远端状态与 resume 绑定 [I07](evidence.md#i07) | 不用 PydanticAI arm 假设同等暂停；审批 decision 到 resume 的故障窗口需补偿 |
| 崩溃后自动继续模型 / 工具任务 | Pi durable 作为实验候选；其余需显式补运行平台 | durable scheduler 与 tool intent 是实际实现 [P07](evidence.md#p07) | 单 owner、replay-safe 及实验 API；imh boot 清理、Codex 会话重建、nano interrupted 均不足以直接承诺此需求 |
| 企业业务层需要编码 specialist | imh + Codex 或 Pi worker，属于待验证设计 | 将业务权限与编码执行分工，复用已有执行器 [I03、C03、P01](evidence.md#i03) | 需 adapter、隔离和身份透传；处理双重状态 / 审批 / Skill 生命周期，不能仅套一层 MCP 就算完成 |
| 所有候选都要提供任意外部写入的 exactly-once / 多副本恢复 | 当前不能直接择一满足 | 本次核对没有证据证明任一默认配置满足这组条件 | 要明确事务边界、幂等端点、恢复 owner、lease、补偿与故障实测；Pi durable 不具备跨进程多 owner 保证 |

## 7. 比较验证

本次是深度源码比较，实际执行了版本 / blob / 文件 hash 复核、文档链接与行号检查、两张图的结构及离线渲染检查。没有安装四套完整运行依赖，也没有启动 Agent 服务、数据库、真实模型或外部写工具。[完整验证记录](validation.md)

| 共同检查 | 本次结果 | 可证明的边界 |
| --- | --- | --- |
| 入口 → 循环 → 一次工具 → 继续 / 返回 | 四者均核对直接实现与调用者 [机制 §1](mechanisms.md#1-四条执行路径) | 控制流程及写状态的位置；不能证明同任务成功率 |
| Skill 正文载入后是否授予工具 | 四者逐层比较，imh 的持久依赖授权与其他候选分开 [机制 §2](mechanisms.md#2-skill-从正文到执行权限) | 权限协议的结构；未执行完整对抗测试 |
| 长上下文如何摘要 / 重建 | 四者压缩与状态投影核对 [机制 §3](mechanisms.md#3-上下文压缩与记忆) | 分支条件、保留材料和成本来源；不证明摘要质量优劣 |
| 重启前后 pending 工具 / 审批 | 对不同恢复机制做静态路径分析 [机制 §4](mechanisms.md#4-审批恢复与副作用) | 不把会话恢复误作执行恢复；未做断电或响应丢失试验 |
| 模型质量、任务成功率、延迟、实际费用 | 未执行，模型 / prompt / 数据 / 权限 / 预算 / 重复次数未设定 | 不提供效果排名、倍率或统一成本结论 |

91 个不同源文件、119 段引用的版本校验通过；对应 34 组比较证据。Pi / nanobot / imh 与固定 Git commit 的 blob 一致；Codex 的本次文件 hash 与此前官方 blob 校验清单一致。数字表示来源追溯范围，不是研究优劣或可靠性评分。

## 8. 选择建议与未决问题

对 imh-kernel，最值得保留并强化的是 Core / Bus / 调用身份 / Skill activation 的公共契约。循环、摘要、编码工具和个人渠道不必全部自建，但引入执行器前需要明确工具授权究竟由谁执行检查。直接让 worker 持有广泛凭据再把结果写回 imh，不能保留原有业务权限边界。

如果近期目标是业务 Agent 上线，优先解决宿主认证、业务幂等、审批后续跑窗口、进程内事件 / 大结果引用的持久化边界和部署 owner；这些缺口对生产行为的影响大于新增一种模型工具循环。若目标是编码 specialist，则优先验证 Codex worker 的进程协议、审批事件、取消和 artifacts 映射；如果需要深度改循环或工具，优先验证 Pi 的嵌入路径。[接入责任详解](mechanisms.md#6-组合方案与责任边界)

会改变建议的未决问题包括：实际主场景是业务工作流还是编码；是否必须开源可再分发；是否运行不可信代码；是否要求后台任务跨崩溃自动续跑或多副本；选用模型是否返回可靠 usage、支持目标工具协议 / compaction；调用服务是否真正接收并兑现幂等键。对四者的模型质量和生产可靠性，仍需同条件任务与故障试验。

本报告建议的下一步验证是一个受控共同任务：读取文档 → 并行查询 → 大结果回读 → 提出外部写入 → 人工批准 → 写入后丢失响应 → 重启。固定模型、输入、工具和预算，分别观察权限、重复副作用、恢复状态、流式延迟及 usage；当前没有执行这个试验，不将它列作已验证结果。

## 相关产物

[机制专题](mechanisms.md) · [固定版本证据](evidence.md) · [验证与限制](validation.md) · [文件版本清单](assets/source-manifest.json) · [比较索引](../INDEX.md)
