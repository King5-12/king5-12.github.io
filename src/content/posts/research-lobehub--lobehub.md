---
title: "LobeHub v2.3.2 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "LobeHub 是从 LobeChat 演进而来的开源 AI Agent 工作台，把多模型对话、可配置 Agent、外部工具和知识库收拢在同一个界面里，并把部分工作延伸到定时任务、长期目标和远程设备。平时团队用 AI，经常要在不同模型网页间来回切换，提示词、文件和历史散落各处；一旦需要定时跑任务或操"
tags: ["research"]
---

# LobeHub v2.3.2 研究报告

## 结论摘要

LobeHub 是从 LobeChat 演进而来的开源 AI Agent 工作台，把多模型对话、可配置 Agent、外部工具和知识库收拢在同一个界面里，并把部分工作延伸到定时任务、长期目标和远程设备。平时团队用 AI，经常要在不同模型网页间来回切换，提示词、文件和历史散落各处；一旦需要定时跑任务或操作本机代码，普通云端聊天窗口又够不到本地环境，LobeHub 正是为了解决这类“多模型割裂 + 无法落地执行”的痛点。

它最值钱的设计是把前台会话、运行编排、事件推送和实际执行位置拆开。举个简单例子：你在同一个对话窗口里，既可以让云端模型查知识库、调用 MCP 工具，也可以把改代码的任务派给连上 Gateway 的另一台电脑上的 Codex、Claude Code 或 Copilot CLI，界面上照样实时看到进度并留存记录；定时任务到期时也会复用同一套执行入口把结果写回任务上下文。 [固定版本 README][readme] · [发布说明][release] · [运行路由][dispatcher]

适合先作为已有模型账号团队的内部工作台试点。若目标是嵌入现有产品、商用分发衍生产品，或让无人值守任务承担生产职责，决定采用前应分别核查许可、宿主与设备权限、调度恢复。源码已经显示这些机制的入口及边界，本次验证范围为源码与文档。 [许可证][license] · [Compose][compose] · [调度入口][schedule]

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 项目标识 | `lobehub--lobehub` |
| 研究版本 | `v2.3.2`，`47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31`，2026-11-06 发布。2026-11-10 查阅时 GitHub 标为 Latest。 [发布说明][release] · [源码树][tree] |
| 研究日期与深度 | 2026-11-10，标准研究。固定版本源码与仓内文档为主，Cloud 产品页用于区分供应范围 |
| 范围 | 社区仓库中的 Web、原生 Agent、任务调度、MCP Apps、桌面及设备执行接入。Cloud 的实际运行、企业版授权及独立 Gateway 仓库内部实现另属其各自范围 |
| 许可 | LobeHub Community License 基于 Apache 2.0 并附加条款。原文允许无源码修改的商业使用，并在商业使用条款下要求开发并分发衍生作品取得商业许可。商业改造或分发以原文和具体使用方式核查。 [许可证原文][license] |
| 官方入口 | [上游仓库](https://github.com/lobehub/lobehub) · [自托管文档][docker] · [Cloud 与 Enterprise 计划][plans] |

## 2. 问题与价值

| 场景 | 痛点 | LobeHub 的做法与价值 |
| --- | --- | --- |
| 个人与团队的日常 AI 使用 | 在模型网页间切换，提示词、文件和历史分散 | 用 Agent 保存模型、角色和工具配置，用 Topic/Thread 保存工作上下文。换模型或工具时仍能在同一工作台管理产物。 [运行路由][dispatcher] · [Topic 数据][topic] |
| 重复工作与协作 | 需要人工重复触发，完成结果难回到上下文 | 将任务、执行会话及状态关联，以排程或其他触发方式启动执行。可在任务中看到运行记录。 [任务模型][taskmodel] · [任务 Runner][runner] |
| 工作需要接触代码或本地资源 | 普通云模型的服务端访问不到设备或其既有 CLI 环境 | 通过已连接的设备运行外部 Agent 并回传事件。文件和进程的可访问范围取决于实际执行位置、工作目录与设备权限。 [设备分发][remote] · [进程适配][spawn] |

## 3. 核心能力与边界

| 能力 | 实现与前提 | 源码证据与边界 |
| --- | --- | --- |
| 多模型对话、工具循环 | 原生 Agent 选定 provider 和 model，按该 provider 的适配器调用。模型与工具需有可用配置 | 原生循环从输入进入 `call_llm`，按模型输出执行工具、等待介入或完成。模型对图像、工具和推理字段的兼容性依实际 provider。 [原生 Agent][general] · [模型传输][llm] · [适配器表][models] |
| 知识库与文件 | 原生查询服务，向量路径依赖 embedding 模型与文件索引 | `KnowledgeBaseSearchService` 服务于 chunk 路由及内置工具，接收用户和 workspace 上下文，含文件向量路径与文档搜索路径。索引质量和跨用户授权尚未实测。 [RAG 查询][rag] |
| MCP 与 MCP Apps | 接入外部 MCP Server。交互视图由 `mcp_apps` 开关控制，默认关 | MCP Session 可读取 `ui://` 资源。渲染器检查执行设备和自定义渲染条件，否则使用普通工具结果。 [MCP 服务][mcp] · [特性开关][flags] · [工具视图入口][mcprender] |
| 异构 CLI Agent | Desktop 本机或 Gateway 连接设备等执行目标，需要对应 CLI、凭据和可访问工作目录 | 选路同时考虑 Agent 绑定、桌面环境和执行目标。Copilot CLI 走 ACP 适配，Codex 有独立适配路径。设备分发与托管沙箱是不同执行分支。 [运行路由][dispatcher] · [异构分发][hetero] · [进程适配][spawn] |
| 群组与子 Agent | 原生群组 Supervisor 和子 Agent 运行入口 | Supervisor 可选择单 Agent、并行广播、异步任务或结束。源码能证明分派形式，实际并发稳定性与协作质量需单独验证。 [Supervisor][group] · [子 Agent 调用][subagents] |
| 任务、目标与后台执行 | 任务 Runner 复用 Agent 执行。周期任务、心跳和目标 sweep 各有触发路径 | 周期任务依赖 dispatcher 被触发。目标有事务 claim 与恢复协调代码，具体触发配置及失联场景见下文。 [启动器][launcher] · [任务执行][tick] · [目标恢复][goals] |
| 托管服务与企业版 | Cloud 按计划提供用量、托管能力及支持，Enterprise 页列商业许可与定制项 | 订阅权益以当日产品页为依据。自托管能力以固定版本源码、配置和实际部署核对。 [官方计划][plans] · [Compose][compose] |

## 4. 总体架构

[架构图](assets/architecture.html)展示默认 Compose 的原生聊天，以及应用如何被周期任务触发、如何接入设备。箭头表示请求或事件方向。

```mermaid
flowchart LR
  UI[Web / Desktop UI] -->|tRPC| APP[Next.js 服务端]
  APP --> RT[Agent Runtime]
  RT -->|模型请求| LLM[模型提供商]
  RT -->|状态与事件| REDIS[Redis]
  RT -->|事件推送| GW[Gateway]
  GW -->|WebSocket| UI
  APP --> PG[PostgreSQL]
  RT --> PG
  APP --> S3[S3 / RustFS]
  APP -->|设备分发| GW
  GW --> DEV[已连接设备与外部 CLI]
  CRON[外部周期触发] -.->|Schedule dispatch| APP
```

| 层 | 职责与状态归属 |
| --- | --- |
| 界面 | React、Vite SPA 与 Zustand 聊天状态负责输入、乐观消息、运行路由、事件投影。Electron 提供本机设备能力。 [构建入口][package] · [发送动作][send] · [运行路由][dispatcher] |
| 应用 API | Next.js 承载后端入口。聊天使用 tRPC，后台 workflow 使用 Hono。应用服务处理 workspace 和会话授权、配置解析、会话与消息写入。 [聊天 API][exec] · [Workflow 路由][workflow] · [落库入口][turn] |
| 运行与适配 | Agent 决定下一指令，Runtime 执行 step，宿主提供模型、上下文、工具、消息与持久化适配。Context Engine 按处理器顺序组装输入。 [Runtime][runtime] · [上下文适配][context] · [Context Engine][engine] |
| 数据 | PostgreSQL 保存会话、消息、任务及 operation 记录。Redis 承担运行状态和流式事件，非队列模式缺少 Redis 时可用内存实现。文件对象通过 S3 接口保存。 [消息][message] · [运行记录][operations] · [运行状态工厂][factory] · [Compose][compose] |
| 网关及外部依赖 | 默认 Compose 的独立 Gateway 提供浏览器事件中继和设备连接。SearXNG 提供联网检索配置。QStash 可承担定时触发与队列分发，队列模式由 `AGENT_RUNTIME_MODE` 单独选择。 [Compose][compose] · [事件通知器][notifier] · [运行环境配置][env] |

Gateway 模式描述执行与事件传输的位置，queue 模式描述 step 的调度方式。默认 Compose 打开前者，固定 Compose 文件本身未指定 `AGENT_RUNTIME_MODE=queue`，部署者可经环境配置选择。单实例 Gateway 说明明确指出中继状态在内存，容器重启会丢失在途运行的 Gateway 状态。PostgreSQL 的消息历史与 Redis 的运行记录各有生命周期，不能据此保证在途运行可恢复。 [Compose][compose] · [首步调度][createop] · [运行状态工厂][factory]

## 5. 核心流程与关键概念

[查看核心执行流程图（HTML）](assets/core-flow.html)。图中展示原生消息经鉴权、创建 Operation、加步锁执行 Step、调用模型并经 Gateway 实时推回界面的主链路，以及周期任务复用入口和工具调用分支。

### 普通消息到原生 Agent 回复

以下选取已登录用户在已有或新 Topic 中发送文本、使用默认 Compose Gateway 模式、原生服务端模型的路径。Agent 是运行配置，Topic 是持久会话，Thread 是其中的分支，Operation 是某次执行的状态单位，Step 是可调度的执行单元。 [Topic 与 Thread][topic] · [运行记录][operations] · [Step 入口][step]

```mermaid
sequenceDiagram
  participant U as 会话界面
  participant A as tRPC / AiAgentService
  participant R as Agent Runtime
  participant M as 模型提供商
  participant G as Gateway
  U->>A: execAgent（消息、会话上下文）
  A->>A: 检查 Agent / 会话访问，写入消息
  A->>R: 建立 Operation 并调度首个 Step
  A-->>U: operationId、消息与订阅信息
  U->>G: WebSocket 订阅 Operation
  R->>M: 组装上下文并调用模型
  M-->>R: 文本、工具调用及可用的 usage
  R-->>G: 推送增量与运行状态
  G-->>U: 投影到会话
  opt 工具调用获准
    R->>R: 执行工具并调度下一步
  end
  R->>R: 保存阶段结果并收尾或等待介入
```

1. 输入组件的发送动作转到全局聊天 Store。Store 管理乐观消息和新 Topic，选择 `gateway`、`client` 或 `hetero`。Gateway 路径将消息上下文和客户端生成的标识传给 `execAgentTask`，后者调用 `aiAgent.execAgent`。 [界面调用][input] · [发送动作][send] · [Gateway 传输][gateway] · [客户端服务][clientsvc]
2. `execAgent` 检查 Agent 的 workspace 访问权，以及 Topic、消息、Thread 锚点或审批引用的访问权。 `startComposerRun` 进入 `AiAgentService.execAgent`，由 `execAgentTurn` 准备这一轮。 `turnSetup` 创建或复用 Topic，建立用户消息和助手占位，随后创建 Operation 并通过本地队列或 QStash 调度首个 Step。 [聊天 API][exec] · [Composer Run][composer] · [执行编排][turnrun] · [消息建立][turn] · [首步调度][createop]
3. `executeStep` 在运行前尝试取得 step 锁，刷新运行租约，读取状态并检查能否继续。 `GeneralChatAgent` 根据当前结果决定 `call_llm`、工具批次、等待介入或完成。宿主根据模型和工具条件构造上下文并调用模型，收集增量结果，保存 Step 并决定是否调度下一步。 [Step 实现][step] · [Agent 指令][general] · [Runtime][runtime] · [上下文适配][context] · [模型调用][attempt]
4. 服务端通过 Gateway notifier 推送事件，浏览器订阅 Operation 并处理增量。客户端有重连和重读消息路径。执行失败进入 `failStep`，模型重试受错误分类和 provider 预算约束，启动阶段的取消有清理分支。步锁、客户端重连、已落库的消息分别处理重复交付、订阅故障和可读历史，覆盖的故障阶段不同。 [事件通知器][notifier] · [客户端订阅][gateway] · [失败处理][failure] · [模型重试][llm] · [首步调度][createop]

### 周期任务如何启动一次 Agent Run

`startServer.js` 在具备 `QSTASH_TOKEN` 和 `APP_URL` 时向 QStash 注册每 10 分钟的周期任务扫描。 `POST /api/workflows/task/schedule-dispatch` 从数据库取可执行任务，按 cron、时区、启用时间和已有运行/预留时间判断最近到期时点。默认容忍窗口 25 分钟，超窗时点跳过。数据库以 compare-and-swap 预留发生时点，抵御重复扫描。 [启动器][launcher] · [调度扫描][schedule] · [cron 判定][cron] · [数据库预留][reservation]

队列模式发布到 `schedule-execute`，本地模式由已被触发的扫描直接调用 `runScheduleTick`。发布或本地执行抛错时会尝试释放预留。Tick 再检查删除、归档、暂停、终态、紧急待处理项和次数上限，最后以 `trigger: 'schedule'` 进入 TaskRunner，再走同一个 `AiAgentService.execAgent`。这个预留防重针对扫描阶段，队列发布成功后的投递、状态变化和工具外部写入仍需独立验证。 [分发][schedule] · [执行入口][scheduleexecute] · [运行前复核][tick] · [任务 Runner][runner]

在默认 Compose 与仓内注册调用点中，周期扫描的自动触发来自上述 QStash 注册。LocalTaskScheduler 的 `setTimeout` 属于任务心跳路径。另有单次预约 Topic 的 `scheduled-topic-dispatch` 入口，本次检索全仓同名路径，未定位到 Compose 启动器的默认注册。该 Workflow 的 Next.js POST 路由直接转给 Hono，`qstashAuth` 在未配置签名 key 时跳过签名检查。部署到公网前需核对签名配置与反代访问规则。 [周期启动器][launcher] · [心跳调度][heartbeat] · [预约执行][scheduledtopic] · [HTTP 入口][workflowhttp] · [Workflow 验签][qauth]

## 6. 关键设计与取舍

| 设计 | 收益 | 代价与成立条件 |
| --- | --- | --- |
| 会话统一，运行位置可切换 | 原生工具循环、桌面 CLI、远端设备可共享 Topic 和消息体验。远端设备由 Gateway 触发执行，CLI/ACP 适配处理进程协议和回传。 | 运行行为仍受具体宿主约束，包括本地凭据、工作目录、外部 Agent 的会话恢复与模型选择。对 Codex、Claude Code 等逐项验证所需功能。 [运行路由][dispatcher] · [远端设备分发][remote] · [CLI 执行][clitask] · [进程适配][spawn] |
| 状态与传输分离 | 同一套运行可借助数据库保留结果，使用 Redis 承载运行状态，并通过 Gateway 把事件实时送回界面。 | 故障排查需关联多个状态源。Compose 的 Gateway 进程内状态丢失与 Redis、数据库可用性是不同故障，需要分别演练。 [Compose][compose] · [状态工厂][factory] · [Step 保存][step] |
| MCP 工具结果可变成交互视图 | 工具输出可直接呈现操作界面。HTML 放在无 `allow-same-origin` 的 iframe，通过 `postMessage` 与宿主通信。 | 宿主仍需限制资源和工具范围。当前实现有 CSP、同一 MCP Server 路由与允许/确认/拒绝策略，并能退回普通结果。对高权限连接器仍需验证服务器授权和部署配置。 [视图入口][mcprender] · [iframe 与 CSP][frame] · [宿主桥][apphost] · [工具策略][toolpolicy] |
| 任务复用会话运行 | 人工执行、周期任务共享 Agent 逻辑和结果展示，预留与运行前复核分别处理竞争。 | 周期精度受扫描频率影响，超窗跳过，后台配置和恢复演练决定是否满足生产目标。 [cron][cron] · [分发][schedule] · [任务 Runner][runner] |

## 7. 场景适配

| 场景 | 判断 | 条件 |
| --- | --- | --- |
| 团队统一使用多个模型、知识库和 MCP | 适合试点 | 先选一组模型与工具，确认身份、文件存储、网络出口与备份。 |
| 从同一界面协调多个代码 Agent | 有条件适合 | 先选一种 CLI 与一台明确授权的设备，验证目录隔离、停止、恢复和结果回传。 |
| 日报、例行检查等允许一定延迟的定时任务 | 有条件适合 | 验证周期触发、时区、重复投递、失败补偿，带外部写入的工具自身要具备幂等。 |
| 需要每个时点都补跑、严格一次执行的任务 | 当前证据不足以采用 | 固定实现的扫描只选择窗口内最近时点。外部副作用的准确一次性需要对应业务与运行证据。 [cron][cron] · [执行前复核][tick] |
| 把 Agent 底座嵌入现有产品，或分发商用衍生产品 | 优先核对许可和二次开发成本 | Runtime 的接口可作设计参考。采用完整应用会一并引入会话、权限、数据及传输约定。 [运行服务][step] · [许可证][license] |

## 8. 优点、局限与成熟度

- 产品入口丰富，关键链路有模块边界及单测。发布说明记录了本次 127 个合并 PR、11 名贡献者、四类 canary CI 通过，并列出间歇失败及本次迁移范围。该说明同时明确发布晋升未做新的产品验收。观察日期为 2026-11-10。 [发布说明][release] · [调度测试源码][scheduletest]
- 自托管栈包含数据库、Redis、S3、Gateway 与联网检索。默认数据库使用 ParadeDB PostgreSQL 17，FTS 默认 `pg_search`，固定版文档提供 `pg_like` 与 Elasticsearch 选项。更换数据库前需核对扩展和迁移，更换搜索后端还要验证索引回填及增量。v2 从旧版升级需迁移到 Better Auth 和服务端数据库模式。 [Compose][compose] · [全文检索][fts] · [v2 迁移][migration]
- 交付风险集中在公网 Workflow 权限、设备执行授权、存储配置和升级。固定 Compose 的 RustFS 初始化命令包含把 S3 访问变量写入日志的语句，还配置了允许任意来源的桶 CORS，以及对默认桶对象的匿名读取策略。生产配置需要单独检查日志、桶策略、网络暴露和网关凭据。本次没有采集运行日志或凭据。 [Compose 初始化][composeinit] · [桶策略模板][bucket] · [Workflow 验签][qauth] · [部署文档][docker]
- 多副本恢复时间、吞吐、RAG 命中率、工具审批绕过与隔离强度，以及社区版与 Cloud 在任务和沙箱上的实际覆盖差距，均无本次运行数据。

## 9. 上手路径与验证

按固定版 Docker Compose 文档准备 app、数据库、对象存储和网关。将文档中的默认端口视为上游示例，复现该版本时固定应用镜像和依赖版本，确认浏览器可访问 S3 与 Gateway 公共地址，反代支持 WebSocket。启动后先登录、配置一个模型，开一个 Topic 发消息，再刷新验证消息历史。第二轮分别验证 MCP 审批、周期触发和设备 CLI。 [Docker Compose 文档][docker] · [发布迁移说明][release]

| 核对项 | 结果 |
| --- | --- |
| 上游快照 | 从官方 HTTPS 仓库获取 `v2.3.2`，本地 HEAD 与发布页 commit 一致。独立源码位于 `projects/lobehub--lobehub/` |
| 执行与失败边界 | 静态核对聊天输入、鉴权、落库、step、模型和订阅；对照周期任务预留及 MCP Apps 回退与审批调用 |
| 使用量记录 | 源码有 `messages.usage`、`topics.usage` 及每步 OTel token 属性。失败重试、后台任务和异构 CLI 的完整采集覆盖尚未核实。实际用量需用目标环境和 provider 对账。 [消息用量][message] · [Topic 汇总][topic] · [Step 追踪][step] |
| 交付物 | 核对源码链接与行号、版本登记和报告相对链接。架构 HTML 通过 diagram-design 结构自检，并按源码复核节点与连线。浏览器呈现未实测。 |
| 运行验证 | 本次为静态研究。没有启动服务、执行测试套件或发起模型调用，时延、token 消耗和生产可用性无实测数据 |

## 10. 结论与可借鉴点

- 优先借鉴 `Agent → Topic → Operation → Step` 的分层，以及运行事件投影。工作台可以统一用户体验，同时显式记录谁在何处执行、用哪套凭据和状态。
- 调度值得复用的是「到期计算、数据库预留、执行前复核」三段设计。若业务要求补齐全部漏跑或安全重放写操作，应另定持久化与幂等契约。
- 采用分界由场景决定。统一聊天工作台可从单模型、单工具试点。托管型 7×24 Agent 运营需增加停机、任务重放、设备断连和权限验证。商用二次开发先落实分发场景的授权。

[tree]: https://github.com/lobehub/lobehub/tree/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31
[release]: https://github.com/lobehub/lobehub/releases/tag/v2.3.2
[plans]: https://lobehub.com/pricing
[readme]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/README.md
[license]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/LICENSE
[compose]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docker-compose/deploy/docker-compose.yml
[composeinit]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docker-compose/deploy/docker-compose.yml#L150-L162
[bucket]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docker-compose/deploy/bucket.config.json
[docker]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docs/self-hosting/platform/docker-compose.zh-CN.mdx
[migration]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docs/self-hosting/migration/v2/breaking-changes.zh-CN.mdx
[fts]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docs/self-hosting/advanced/full-text-search.zh-CN.mdx
[flags]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/docs/self-hosting/advanced/feature-flags.zh-CN.mdx
[dispatcher]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/store/chat/slices/agentRun/actions/dispatch/agentDispatcher.ts#L111-L191
[send]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/store/chat/slices/agentRun/actions/entries/conversationLifecycle/index.ts
[gateway]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/store/chat/slices/agentRun/actions/transports/gateway/gateway.ts
[clientsvc]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/services/aiAgent.ts#L318-L342
[input]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/features/Conversation/store/slices/message/action/sendMessage.ts
[topic]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/database/src/schemas/topic.ts
[message]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/database/src/schemas/message.ts#L95-L155
[operations]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/database/src/schemas/agentOperations.ts
[runner]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/taskRunner/index.ts
[taskmodel]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/database/src/schemas/task.ts
[remote]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/pipeline/heteroDispatch/remote.ts
[hetero]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/pipeline/heteroDispatch/index.ts
[spawn]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/heterogeneous-agents/src/spawn/spawnAgent.ts#L461-L527
[clitask]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/cli/src/tools/heteroTask.ts#L194
[general]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/agent-runtime/src/agents/GeneralChatAgent.ts
[models]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/model-runtime/src/runtimeMap.ts
[llm]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/modules/AgentRuntime/adapters/ServerLLMTransport.ts
[attempt]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/modules/AgentRuntime/adapters/serverCallLlmAttempt.ts#L251-L403
[rag]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/knowledgeBase/index.ts#L84-L228
[mcp]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/mcp/index.ts#L232
[mcprender]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/features/Conversation/Messages/AssistantGroup/Tool/Detail/Render/index.tsx#L75-L102
[frame]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/features/MCPApp/frameDocument.ts
[apphost]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/features/MCPApp/appHost.ts#L127-L181
[toolpolicy]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/features/MCPApp/toolCallPolicy.ts
[group]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/agent-runtime/src/groupOrchestration/GroupOrchestrationSupervisor.ts
[subagents]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/subAgentRuns.ts
[goals]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/goal/taskRecoveryCoordinator.ts
[launcher]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/scripts/serverLauncher/startServer.js#L174-L232
[schedule]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/task/handlers/scheduleDispatch.ts
[scheduleexecute]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/task/handlers/scheduleExecute.ts
[scheduledtopic]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/task/handlers/scheduledTopicDispatch.ts
[scheduletest]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/task/handlers/__tests__/scheduleDispatch.test.ts
[tick]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/taskRunner/scheduleTick.ts
[cron]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/utils/src/cronEval.ts
[reservation]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/database/src/models/task/scheduling.ts#L43-L88
[heartbeat]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/taskScheduler/impls/index.ts
[qauth]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/middlewares/qstashAuth.ts
[workflow]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/router-hono/workflows/index.ts
[package]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/package.json
[exec]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/routers/lambda/aiAgent/exec.ts#L211-L295
[composer]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/composerRun.ts
[turnrun]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/pipeline/execTurn.ts
[turn]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/aiAgent/pipeline/turnSetup.ts#L910-L1055
[createop]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/agentRuntime/AgentRuntimeService/createOperation.ts#L286-L352
[step]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/agentRuntime/AgentRuntimeService/executeStep/index.ts
[failure]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/services/agentRuntime/AgentRuntimeService/executeStep/failure.ts
[runtime]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/agent-runtime/src/core/runtime.ts
[engine]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/context-engine/src/pipeline.ts
[context]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/modules/AgentRuntime/adapters/ServerContextBuilder.ts
[notifier]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/modules/AgentRuntime/GatewayStreamNotifier.ts
[factory]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/apps/server/src/modules/AgentRuntime/factory.ts
[env]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/packages/env/src/app.ts#L150-L165
[workflowhttp]: https://github.com/lobehub/lobehub/blob/47bd681c0b3f91edc5e1bc6ab5d634a4b1311d31/src/app/%28backend%29/api/workflows/%5B%5B...route%5D%5D/route.ts
