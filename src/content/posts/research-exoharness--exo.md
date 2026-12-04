---
title: "Exo 深入研究：持久 Agent 运行时与自我修改机制"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "可以把 Exo 理解成给编程 Agent 准备的“统一后台底座”。就像公司把“干活的员工”和“排班系统、保险箱、独立工位”分开管理一样，Exo 把 Harness 的决策逻辑（由 Codex、Claude Code、Pi 或自定义 Harness 决定怎么看上下文、调模型和用工具）与 运行基础设施（"
tags: ["research"]
---

# Exo 深入研究：持久 Agent 运行时与自我修改机制

## 结论摘要

可以把 Exo 理解成给编程 Agent 准备的“统一后台底座”。就像公司把“干活的员工”和“排班系统、保险箱、独立工位”分开管理一样，Exo 把 **Harness 的决策逻辑**（由 Codex、Claude Code、Pi 或自定义 Harness 决定怎么看上下文、调模型和用工具）与 **运行基础设施**（线程、持久队列、事件记录、隔离沙箱、凭据保险箱和 HTTP 接口）拆开。比如你想把一个代码排查 Agent 封装成公司内部 HTTP 服务，用户关掉网页后任务还得继续跑、API 密钥不能明文暴露给沙箱、以后还想随时从 Codex 换成 Claude Code，Exo 正是针对这类需求，比再造一个模型调用循环更有价值。[E01](evidence.md#e01) [E03](evidence.md#e03)

看这个项目时要分清三件事：当前主线的通用运行时、`examples/self-improving-agent` 自我改进示例，以及 2026 年 10 月的论文实验。当前 README 已把早期自我进化产品介绍归档；直接选用 Codex Harness 并不会自动获得“自己改代码变强”的循环。[E01](evidence.md#e01) [E12](evidence.md#e12)

建议把它作为 Agent 基础设施的深入验证候选，并优先借鉴其状态与恢复设计。直接用于关键业务前，应先实测具体 Harness 的中断语义、凭据隔离、沙箱文件持久性和升级兼容性。当前源码已有实质工程实现，但文档与代码存在漂移，部分统一配置仍在规划中；论文报告的效率收益也不能直接外推为当前所有 Harness 的效果。[E08](evidence.md#e08) [E11](evidence.md#e11) [E16](evidence.md#e16)

本次完成固定源码追踪、官方资料核对和 15 项局部行为探针；未启动 Exo、未进行真实模型 E2E、未复现论文。探针全部通过，仅覆盖恢复保护与 token 累计函数。[验证记录](validation.md)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 可自托管、可替换 Harness 的持久 Agent 运行时，提供 CLI、HTTP 与沙箱基础设施 |
| 项目标识 | `exoharness--exo` |
| 上游 / 文档 | [exoharness/exo](https://github.com/exoharness/exo) / [官方文档](https://exoharness.ai/docs/) |
| 固定版本 | `08b9a7bde64024782b5f77898490c1418884d6ae`，获取时 `main` HEAD |
| 快照 | [固定源码树](https://github.com/exoharness/exo/tree/08b9a7bde64024782b5f77898490c1418884d6ae) |
| 提交时间 | 2026-11-11 03:56:40，Asia/Shanghai；主题为 Firecracker 快照预算与类型化错误 |
| 研究日期 | 2026-11-11，Asia/Shanghai |
| 研究深度 | 标准十项研究，深入当前请求链路、自我修改机制与失败边界 |
| 文档版本 | 优先使用同 commit 的 `website/docs-src/`、`docs/`；在线站点与论文按研究日查询 |
| 技术栈 | Rust 2024 edition、Rust 最低版本声明 1.95；TypeScript；workspace 版本字段为 0.1.0 |
| 许可证 | [当前 LICENSE](https://github.com/exoharness/exo/blob/08b9a7bde64024782b5f77898490c1418884d6ae/LICENSE) 为 MIT；运行所需第三方 Harness、模型服务、镜像另有各自条件 |
| 范围 | 原生 Runtime、三种主要 Harness、持久状态、队列、凭据/出口、SmolVM/Firecracker、自我改进示例；Cloudflare 作为独立部署边界核对 |
| 核心问题 | 如何托管 Agent？恢复到底恢复什么？自我改进修改什么、由谁激活？哪些设计值得复用？ |

这不是 `exo-explore/exo` 的多设备分布式模型推理项目。本文始终研究用户给出的 `exoharness/exo`。

## 2. 主要问题与项目价值

| 需求 | 常见工程负担 | Exo 的实现方向 | 实际价值与条件 |
| --- | --- | --- | --- |
| 将交互式 Agent 用于业务 API | 自建任务队列、客户端断线重连、日志和环境管理 | Markdown Agent 定义 + managed HTTP + 持久 turn 队列 | 减少每个 Harness 各造一套基础设施；仍需宿主部署与业务集成 |
| 更换模型与 Harness | 各家 SDK、工具事件和会话状态不同 | 共享 Exo 事件记录，Harness 适配各家原生运行时 | 统一外层接口；上下文重建和恢复语义仍不同 |
| 让 Agent 访问私有服务 | 把 API key 注入 shell，模型或工具容易读出真实值 | Vault + 占位凭据 + 出口代理按目的地替换 | 降低沙箱内泄露真实密钥的机会；不约束可信宿主模块的任意代码 |
| 长任务故障后继续 | 进程死掉后不清楚工具是否执行成功 | 先记请求/结果、保留 turn 身份、恢复时核对原生状态 | 对结果未知的副作用选择拒绝恢复；不是外部操作 exactly-once 保证 |
| 在工作中优化 Agent | 外部离线优化循环与正在执行的系统分离 | 示例允许读改 Harness、动态工具并请求 guardian 激活 | 可改代码、提示与工具；能否改善取决于模型能力和评估机制 |

以上前四项由当前运行时与源码支持；最后一项属于特定示例与论文的研究方向。[E02–E15](evidence.md)

## 3. 核心能力与边界

| 能力 | 当前实现与前提 | 关键边界 | 证据 |
| --- | --- | --- | --- |
| Markdown 定义 Agent | frontmatter 解析 Harness、model、MCP、resources 等；正文作为指令 | 并非文档中所有未来配置都已进入执行链路 | 源码：[E02](evidence.md#e02)、[E16](evidence.md#e16) |
| 多 Harness | Codex app-server、Claude Agent SDK、Pi 原生进程适配 | 统一事件不等于相同提示、工具行为和模型效果；换 Harness 不承诺原生内部状态等价迁移 | 源码：[E07](evidence.md#e07)、[E08](evidence.md#e08) |
| 持久提交与顺序执行 | 保存 `TurnSubmission`，同一 thread 单 active turn，幂等回执、取消/挂起 | 默认回执去重窗口为 24 小时；持久控制任务可保留回执；外部副作用另论 | 源码：[E04](evidence.md#e04)、[E05](evidence.md#e05) |
| 历史与 artifacts | UUIDv7 事件、追加写入、版本化 bytes，游标查询/watch | 操作语义不是存储不可篡改认证；拥有宿主文件写权限的代码不在此保证内 | 源码：[E06](evidence.md#e06) |
| 中断恢复 | Codex 提供 `resumeTurn` 和原生工具结果核对 | Claude Code/Pi 当前没有该导出；完整历史保留与中断 turn 续跑必须分开 | 源码 + 局部探针：[E08](evidence.md#e08) |
| 多沙箱后端 | 默认 SmolVM；有 Docker、Apple container、Firecracker、local_process 及托管后端注册 | 后端列在枚举中不代表隔离、代理、快照能力相同；local_process 无主机隔离 | 源码：[E09](evidence.md#e09) |
| 凭据替换 | 原生本地路径使用 SmolVM/Firecracker；请求同时通过网络策略和 secret 目的地策略 | 原生 MCP 凭据路径要求 HTTPS/443；自托管不自动保证模型供应商零留存 | 源码：[E10](evidence.md#e10) |
| 快照与 rewind | 文件系统与完整 VM 快照分开建模 | 文件快照不保留运行进程；fork 历史不恢复文件；远程 API 的副作用不随快照回滚 | 源码：[E11](evidence.md#e11) |
| 用户与 Vault | 原生服务有 OIDC、caller scope、个人 vault、共享模式 | `global` 面向准入用户共享；共享线程历史和文件可能含个人凭据取回的数据 | 源码/官方说明：[E17](evidence.md#e17) |
| 自定义工具 | 自定义 TS Harness 与共享 Responses loop 能加载模块；支持 client tools/MCP | 宿主 TS 模块是可信代码；统一环境工具声明及三种 coding Harness 的模块加载仍有缺口 | 源码：[E13](evidence.md#e13)、[E16](evidence.md#e16) |
| 自我改进 | 单独示例提供 `manage_tool`、自我源码地图、`rebuild_and_restart_exo` | 不是每个 managed Agent 默认能力；guardian 的构建通过不说明任务效果提升 | 源码：[E12](evidence.md#e12)、[E14](evidence.md#e14) |
| usage/cost | messages 事件可带模型、输入/输出/cache token 与成本；有 Braintrust tracing 接口 | 依赖 Harness 上报；硬崩溃、后台任务与重试的覆盖完整性需真实验证 | 源码 + 局部探针：[E15](evidence.md#e15) |

### 必须按类型阅读的快照能力

| 路径 | 当前源码行为 | 采用条件 |
| --- | --- | --- |
| SmolVM 文件系统快照 | 停机打包，包含 workspace；恢复通过 `acquire_with_proxy(Restore, ...)` 重新取得代理绑定，并恢复挂载 | warm 模式、managed lifecycle、后端版本/文件系统能力；不保留进程内存 |
| Firecracker 文件系统快照 | 独立 `snapshot_filesystem` / `restore_filesystem` 路径；记录 overlay、workspace 和资源盘；恢复可建立新代理 | 后端版本与磁盘布局校验、快照存储预算；仍需组合实测 |
| Firecracker 普通完整 VM 快照 | `capture_snapshot_locked` 明确拒绝 egress proxy、durable filesystem 与 resource mounts | 受限配置；模板捕获有另外的严格前提，不能视为普通带凭据任务的完整快照 |

同快照的概览文档仍称 SmolVM 拒绝代理快照，与当前文件系统路径不一致。本文以具体函数为准，仅确认实现存在，不把源码路径当成真实环境通过。[E11](evidence.md#e11)

## 4. 总体架构

[查看详细架构图](assets/architecture.html)。图聚焦原生托管 Codex 的路径；把后端实现合并成一个沙箱节点，Cloudflare 与自我改进示例在下文单独解释。

```mermaid
flowchart LR
  C[CLI / HTTP 客户端] --> R[Runtime 与持久 turn 队列]
  R --> H[HarnessExecutor / TS 适配器]
  H -->|事件与状态 RPC| R
  R --> D[Exo 事件与版本化 artifacts]
  H -->|受管进程| S[隔离沙箱内的原生 Harness]
  S --> P[出口代理]
  V[Vault 与目的地策略] --> P
  P --> M[模型 / MCP / 业务 API]
```

| 层 / 组件 | 职责与抽象 | 主要依据 |
| --- | --- | --- |
| `crates/cli` | 解析 `exo run`；加载定义、打开线程、REPL 或 serve | [E02](evidence.md#e02) |
| `crates/managed-agents` | AgentDefinition、frontmatter、HTTP 契约、权限与 Vault 模型 | [E02](evidence.md#e02) |
| `crates/executor` | Runtime、provider、HarnessExecutor、队列执行、恢复、流式结果与适配器 | [E03–E05](evidence.md) |
| `crates/exoharness` | Agent/Thread/Turn handles、事件、artifacts、Storage、sandbox、vault 与 access policy | [E06](evidence.md#e06)、[E09](evidence.md#e09)、[E10](evidence.md#e10) |
| `exoharness/typescript` | 宿主 TS 协议客户端、工具注册、模型调用工具库、Codex 适配与事件投影 | [E07](evidence.md#e07)、[E13](evidence.md#e13) |
| 原生 coding Harness | 在沙箱中执行 Codex/Claude Code/Pi；Exo 适配器处理各自协议 | [E07](evidence.md#e07) |
| 外部依赖 | 模型供应商、MCP/业务 API、沙箱镜像与 provider | [E09](evidence.md#e09)、[E10](evidence.md#e10) |

### 状态由谁拥有

原生 `BasicExoHarness` 通过 `Storage` 接口保存对象；本地实现使用 `object_store::LocalFileSystem`，事件为单对象或批对象，队列为 `turn_queue.json`，artifact 内容按版本保存。不能因为 workspace 依赖里出现 SQLx，就将当前本地 canonical event store 描述成 PostgreSQL 数据库。[E05](evidence.md#e05) [E06](evidence.md#e06)

Exo 事件是共享的持久记录；原生 Harness 可能另有自己的缓存、thread ID 和会话文件。适配器需要把这两种状态关联起来。沙箱文件又是第三类状态，恢复历史不能推出文件或外部系统已恢复。[E07](evidence.md#e07) [E08](evidence.md#e08)

### 原生与 Cloudflare 的部署边界

原生服务采用一个 root 的服务锁，默认存储协调器面向单进程/单对象 owner；其注释明确要求竞争 worker 使用自己的事务协调器。因此不能把多个原生实例指向同一存储，直接推断横向扩容成立。[E05](evidence.md#e05) [E17](evidence.md#e17)

Cloudflare 是独立实现：共享 Rust 编译到 WASM，thread 由 Durable Object 持有队列与 alarm，account 管理共享状态，较大对象进入 R2。该部署说明限定为 basic/Codex 等能力，并明确目前所有准入用户共享 account 的 agents/vaults，没有 per-user authorization。原生 OIDC 的用户隔离不能直接套到该部署。[E18](evidence.md#e18)

## 5. 代表性真实调用路径与核心概念

[查看核心执行流程图](assets/core-flow.html)。图展示一次 HTTP/CLI 请求经持久入队返回 202、认领队首驱动沙箱内原生 Codex、投影事件并确认出队的主链路，同时标出中断恢复安全核对与客户端游标续读路径。

### 一次 HTTP 输入如何变成 Codex 结果

以下为源码调用路径；不是本次实际发出 HTTP 请求的记录。

1. CLI 的 `load_definition → AgentDefinition::load` 读取 Markdown；`open_agent` 创建/更新保存的定义，`open_thread` 确定线程、environment 与 vault。[E02](evidence.md#e02)
2. 原生 listener 将 `/exo` 转交共享 managed dispatcher。当前主路径为 `POST /exo/agent/{agent_id}/thread/{thread_id}/turn`；路由调用 `prepare_turn → submit_turn`，在独立宿主任务中完成接收，返回 HTTP 202 回执；请求方断线不取消已接收工作。简化的 agent-less 路由仍列在规划中。[E03](evidence.md#e03) [E16](evidence.md#e16)
3. `Runtime::accept_local_turn` 检查 caller、解析配置、创建 `TurnRecord`，向 coordinator `enqueue`。回执去重与执行启动分开；已持久接收但唤醒失败时保留队列工作。[E04](evidence.md#e04)
4. `claim → run_queue → start → open_queue_head` 保证同 thread 顺序执行；恢复路径重新检查提交者及其资源访问权，避免把后台执行视为永久授权。[E04](evidence.md#e04)
5. `start_local_turn` 准备资源与 Harness，调用 `begin_turn` 写入输入及 work 事件，然后向 Harness 提交 `ExecutorTurn`。[E04](evidence.md#e04)
6. Codex 入口导出 `createCodexHarness(version)`；适配器准备模型绑定，在受管沙箱中启动或复用 Codex app-server，通过 `thread/start` 或 `thread/resume`、`turn/start` 驱动原生 Harness。[E07](evidence.md#e07)
7. 原生 `item/started`、`item/completed` 等通知投影成 Exo messages/tool events；`codex_item_projected` 记录已投影项，降低恢复重复投影风险；token 通知单独累计。Exo 并不重新发明 Codex 的完整内部推理循环。[E07](evidence.md#e07) [E15](evidence.md#e15)
8. Harness 完成后持久化终态；queue 检查 journal，再 acknowledge 队首。客户端通过 `event/watch?after=EVENT_ID` 衔接持久事件。进度流与持久事件记录是不同接口层次。[E03](evidence.md#e03) [E04](evidence.md#e04)

```mermaid
sequenceDiagram
  participant C as 客户端
  participant R as Runtime
  participant Q as 持久队列/事件
  participant H as Codex 适配器
  participant S as 沙箱内 app-server
  C->>R: 提交 turn
  R->>Q: enqueue + 幂等回执
  R-->>C: 202 + turn ID
  R->>Q: claim / begin_turn
  R->>H: StartTurn
  H->>S: thread/start 或 resume；turn/start
  S-->>H: 消息、工具、usage 通知
  H->>Q: 通过运行时追加 Exo 事件
  Q-->>C: event/watch 游标续读
  R->>Q: 终态确认后 acknowledge
```

### 恢复路径为什么会主动失败

`savedCodexRecovery` 从当前 turn 的持久事件重建原生 thread/turn ID、已投影 item、未闭合工具和审批状态。如果记下了启动意图却没有记下原生 turn ID，会拒绝安全恢复。随后根据原生进程是否存活，尝试重连、读取完整 turn、恢复原生 thread，或以 Exo 历史重建。[E08](evidence.md#e08)

`assertNativeToolSafety` 要求能确认未闭合工具的结果；没有对应 item、工具仍在运行、历史仅为摘要，都可能导致拒绝。这避免把一次不确定的支付、写库或 shell 操作简单重试。该机制提供的是保守恢复边界；工具本身仍需要幂等键或业务补偿。[E08](evidence.md#e08)

| 概念 | 在实现中的意义 |
| --- | --- |
| Agent | 身份及默认定义；不等于一个永久运行的进程 |
| Thread | 历史、配置及执行归属；底层有 Conversation 命名的兼容类型 |
| Session | 客户端交互上下文；不是 turn 的唯一生命周期所有者 |
| Turn | 一次输入及其多轮模型/工具执行，有持久身份和终态 |
| Event | canonical 记录；完整记录与实际发给模型的上下文不同 |
| Artifact | 版本化数据对象；可承载记忆或技能，但运行时不强制其语义 |
| Environment / Sandbox | 配置与实例；配置定义镜像、provider、挂载和网络策略 |
| Harness | 解释事件并驱动模型/工具的策略；可有自己的恢复和 compaction 实现 |

## 6. 关键设计与取舍

### 6.1 持久机制与 Harness 策略分离

将完整历史保留在运行时，允许 Harness 构建摘要、裁剪上下文或解释自定义事件，避免把特定 compaction 算法固化进基础设施。更换 Harness 时可以继续利用原始记录，代价是必须维护各家 native 协议到共享事件的语义投影。迁移工具调用、审批和多模态记录时，接口一致只是起点。[E01](evidence.md#e01) [E07](evidence.md#e07)

### 6.2 接收可靠性、执行恢复、外部副作用分开

队列保证已接受输入有持久身份；事件记录说明已经发生什么；Harness 负责判断还能不能恢复；外部服务负责自身事务与幂等。这个分层值得复用。代价是产品层必须向用户呈现 queued、running、failed、suspended 等状态，不能把“请求接收成功”包装成“任务保证成功”。[E04](evidence.md#e04) [E05](evidence.md#e05) [E08](evidence.md#e08)

### 6.3 凭据可使用、真实值留在沙箱之外

沙箱拿到占位值；出口端先校验网络目的地，再经 Vault 校验该 secret 对此 origin/URL 的授权并替换请求头。每次解析可反映轮换/撤销，避免将长寿命真实 key 广播给所有工具。[E10](evidence.md#e10)

这个设计保护的是受约束的沙箱进程。TS Harness/tool modules 在宿主受信任进程中运行；任意宿主代码、可读的密钥挂载、外部响应中已返回的数据，均不能由“占位 key”概念自动保护。采用时应把模块加载、挂载配置与 sandbox API 分别纳入信任设计。[E10](evidence.md#e10) [E13](evidence.md#e13)

### 6.4 自我改进究竟改哪里

当前示例调用链是：`harness.ts` 组装指令和 profile → bootstrap 暴露 `shell / inspect_tools / manage_tool` 与 guardian 工具 → Agent 编辑挂载的源码或安装工具 → `rebuild_and_restart_exo` 原子写入 queued outcome → detached helper 延迟执行固定 `restart-all --build` → guardian 构建 CLI/scheduler、控制重启 → 写结果并尝试追加对话事件。[E12–E14](evidence.md)

这里的“学习”主要体现为代码、提示、工具或技能的变化，不是训练模型权重。工具安装后的新能力与全服务构建重启是两条不同激活路径。内存中的当前模型调用并不会因为代码文件被修改而自动重写。[E12](evidence.md#e12) [E13](evidence.md#e13)

三个边界决定其适用范围：

- guardian 的 `build_all` 直接调用 Cargo build；当前函数未执行任务效果评估或回归门槛。构建通过只说明对应 Rust 构建成立，不能证明所有 TS 改动正确，更不能证明 Agent 变强。[E14](evidence.md#e14)
- 示例启动脚本把整个仓库以 `rw` 挂到沙箱，guardian 脚本也在该树内。此路径下，“在宿主执行 guardian”不足以证明 guardian 文件不可被 Agent 修改；需要额外部署隔离才能满足强保护边界。此为源码导出的边界判断，本次没有进行攻击验证。[E14](evidence.md#e14)
- 在已检查的 guardian 工具、deferred helper、服务脚本中，未发现失败后自动恢复上一代码版本、持续质量回归或防退化闭环；它们主要保存状态与结果、执行构建/重启。其他部署是否另有保护未确认。[E14](evidence.md#e14)

### 6.5 论文证据能支持什么

2026-10-30 的 14 页预印本把可改策略、受保护历史及独立 guardian 分开，默认 guardian 检查构建。作者在 AppWorld 的 3 个 seed 中报告：held-out 通过率同为 96.9%，模型成本从每任务 $0.359 降至 $0.141；含学习阶段总成本下降 43%。较弱模型实验未显示相同改进模式。[论文 §3–5](https://www.krentsel.com/assets/exo/krentsel-exo-preprint.pdf)

本研究据此将论文视为“特定设置下可通过修改 Harness 提升效率”的作者证据；不据此断言持续递归改进、通用智能提升、当前 main 的效果或完整安全性。实验源码与当前 commit 的一一对应关系、完整复现命令和样本外稳定收益未核实。

## 7. 场景适配

| 场景 | 判断 | 决定性条件 |
| --- | --- | --- |
| 内部支持、代码分析、问题复现 Agent，以 HTTP 服务接入业务系统 | 有条件适合原型与验证 | 固定 Harness/镜像，限制外部写入，测试断线、重启、去重与文件恢复 |
| 平台希望保留切换 Codex、Claude Code、Pi 的能力 | 值得深入 | 愿意接受并维护不同 Harness 的恢复和工具语义；不能只测接口形状 |
| 研究上下文策略、工具生成、技能积累 | 适合隔离实验 | 使用自定义 Harness/示例，设置任务评分、成本预算和独立激活门槛 |
| 用已有企业平台托管少量 Agent | 可借鉴组件设计，是否整体引入需比较 | 若平台已有队列、IAM、日志和沙箱，要计算重复基础设施及迁移成本 |
| 要求所有 Harness 在任意故障后无损续跑 | 当前不符合 | Claude/Pi 中断恢复缺口，以及无法确认工具结果时的拒绝策略 |
| 直接把自我改进示例用于不可信多租户生产环境 | 当前不建议 | 宿主 TS 信任边界与可写源码/guardian 边界需重新设计 |
| 无专门运维团队、希望安装后直接获得稳定的完整助手产品 | 当前不优先 | 安装文档尚未完成，部分配置仍在规划，运行后端能力不同 |
| 需要 SaaS 多租户、组织级 ACL 与分布式 HA | 不能仅凭当前材料判定满足 | 原生单 owner 协调约束；Cloudflare 当前 account 共享；需专门架构与验收 |

这些判断针对固定版本；不对未分析的竞争产品作全面比较。

## 8. 优点、局限与成熟度

优点在于工程边界具有可检查的实现：状态 handles、持久队列、Codex 恢复保护、Vault 目的地验证以及快照后端均不是单纯 README 概念。源码还包含故障注入/contract tests；CI 声明覆盖 Linux/macOS Rust、TS、WASM 与两种 VM 集成。这些提高了可研究性，但不能替代本次实际运行。[E04–E11](evidence.md) [E19](evidence.md#e19)

采用成本主要来自四处：Rust/TS 双语言运行面；原生 Harness 与镜像版本耦合；沙箱/凭据/快照组合的兼容矩阵；Agent 语义在不同 Harness 之间的投影。`tools` 配置、通用 overrides、`max_output_tokens` 等还有已知落地缺口，不能按理想声明做平台契约。[E16](evidence.md#e16)

截至研究日，仓库公开且未归档，固定 HEAD 有当天提交；workspace 版本字段为 0.1.0，README 仍提示 under construction。连接器查询该 SHA 的 workflow runs 返回空数组，本次没有可据以声称“当前 HEAD CI 全绿”的执行证据。发布节奏、长期兼容承诺、维护者集中度与生产规模未作完整统计。[E01](evidence.md#e01) [E19](evidence.md#e19)

一个值得关注的成熟度信号是文档漂移：快照概览落后于具体后端实现，Vault 的部分 planned 标记也不能替代源码判断。因此接口采用应锁定 commit 并维护自己的契约验证，升级时检查行为差异。

## 9. 上手路径与实际验证

### 建议的最小验证路径（本次未执行）

1. 从本文 commit 构建，遵循 `Cargo.toml`、`package.json` 和 CI 的版本；优先阅读同版本文档。确认安装过程、JS prepare hook 和沙箱工具所需权限。
2. 准备一种明确的环境与镜像；先使用一个 Harness、一个模型、一个隔离 thread。不要从会清理已有状态的示例 `fresh` 命令开始。
3. 根据官方示例创建 Markdown：选择 `harness: codex`、模型名和 `credential: openai`；将模型凭据导入 Vault 后，用 `exo run agent.md --prompt '...'` 跑最小只读任务。以上是官方上手说明，不是本次执行结果。
4. API 验证先走当前 agent/thread/turn 完整路由。若在本研究工作区启动本地服务，端口应由 WTE 分配并通过 `--bind` 显式传入；不可直接沿用上游文档的示例端口。
5. 依次验证正常完成、客户端断线、服务重启、重复提交、工具执行中断、模型重试、凭据轮换、快照恢复和跨用户拒绝；每条记录实际模型、输入/输出 token、成本与缺失范围。

### 已执行的核验

| 项目 | 结果 | 证明范围 |
| --- | --- | --- |
| 源码版本 | 本地 HEAD 与 GitHub commit 查询一致，独立 checkout 干净 | 报告绑定的版本真实存在 |
| 主请求链路 | CLI/HTTP → queue → Runtime → TS → native Codex → events → completion 已追踪 | 当前代码如何连接；未证明真实环境成功 |
| 恢复保护探针 | 10 项通过 | 目标 turn 选择、完整历史检查、未知/进行中工具拒绝及已知结果放行 |
| token 累计探针 | 5 项通过 | 多轮累加、重复/旧通知去重、相同调用独立计数、未知 usage 保留 |
| 图表与引用 | 自检结果见 [validation.md](validation.md) | 静态结构、源码引用、索引与登记一致性 |
| 整套测试 / E2E / 论文复现 | 未执行 | 无性能、实际恢复率、真实费用或部署安全结论 |

局部探针从固定源码提取纯函数，删除 import、保留实际 helper 并去除 TS 类型后执行；不是重新实现算法。未启动服务、安装依赖、创建容器或调用模型。实测耗时、源码 hash 和逐项结果见 [probe-results.json](probe-results.json)。

已核实项目存在模型 usage 事件与各 Harness 的统计路径；仍未核实真实模型重试、后台任务、崩溃前最后调用等是否完整计入。本轮无真实模型调用，token 为“不涉及”，不是将未知使用量记为零。[E15](evidence.md#e15)

## 10. 研究结论与可借鉴点

推荐优先借鉴三项：把 canonical 历史与上下文视图分开；把持久接收与可安全恢复分开；把凭据选择与真实值注入分开。它们能用于现有 Agent 平台，不要求接受整个 Exo 产品形态。

若进一步采用 Exo，建议先验收“单一 Harness + 单一沙箱后端 + 只读业务工具”，以一次包含故障注入的完整流程决定是否扩展。下面三个未知项足以改变采用结论：

1. 目标业务的工具副作用能否被识别、幂等处理或补偿？需要在工具执行前后分别中断服务验证，不能只测空闲重启。
2. 真实部署中事件、沙箱文件、凭据和模型 usage 的持久范围是否覆盖故障与后台任务？需要按后端实测并与供应商账单/usage 对账。
3. 若开放自我修改，谁控制 guardian、源码发布、回滚与任务效果评估？需要不可由 Agent 改写的激活边界，以及独立的正确性/成本门槛。

若需求是跨 Harness 无损续跑、开箱即用的多租户生产平台，或者不经独立评估就允许 Agent 改写宿主控制面，当前证据不足以支持直接采用。

## 参考资料与产物

- [固定源码证据与漂移记录](evidence.md)
- [验证方法、结果与限制](validation.md)
- [架构图](assets/architecture.html) · [核心执行流程图](assets/core-flow.html)
- [可复跑探针](probes.mjs) · [探针结果](probe-results.json) · [源码清单](source-manifest.json) · [文档检查](document-checks.json)
- [官方当前文档](https://exoharness.ai/docs/) · [历史文档入口](https://exoharness.ai/docs/archive/)
- [作者论文](https://www.krentsel.com/assets/exo/krentsel-exo-preprint.pdf)
- [研究总索引](../INDEX.md)
