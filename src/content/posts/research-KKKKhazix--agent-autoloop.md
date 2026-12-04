---
title: "Agent Autoloop：源码研究与架构"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "Agent Autoloop 是给现有命令行 AI 编程工具（如 Claude Code、Codex）配的一套事件驱动自动化中台，可以把它理解成命令行 Agent 的“自动值班前台”。平时在终端用 Agent，人得一直守在屏幕前追进度，一旦 Agent 停下来问你意见，进程就卡在那干等，断网或关掉终"
tags: ["research"]
---

# Agent Autoloop：源码研究与架构

## 结论摘要

Agent Autoloop 是给现有命令行 AI 编程工具（如 Claude Code、Codex）配的一套事件驱动自动化中台，可以把它理解成命令行 Agent 的“自动值班前台”。平时在终端用 Agent，人得一直守在屏幕前追进度，一旦 Agent 停下来问你意见，进程就卡在那干等，断网或关掉终端还得重头再来；Agent Autoloop 把事件触发、排队调度、记录落盘和人工回复全部接管过来，让 Agent 按规则自动运转。

它最值钱的设计是“问完就下班、答完再续接”。举个简单例子：GitHub 来了一个新 Issue，中台自动叫醒本地 Agent 去查代码；如果遇到拿不准的改动，Agent 会把问题写成一张待办卡片发到飞书或桌面，然后立刻结束本轮进程（等待期间不占进程也不消耗模型费用）；等你几小时后点了回复，中台再把新回答塞回队列，续接原来的会话继续干活。背后靠“确定性决策 + SQLite 事实日志 + 可恢复会话”保证中途断电或重启也不乱套。

建议先用于个人或小团队、边界明确的后台任务与跟进流程（如日报、巡检、Issue 跟进）；若需要多租户权限隔离、强制审批网关和大规模分布式调度，应先补充专项验证与治理设施。这里的适用性判断是基于源码的分析推断，不是生产验证结论。

## 1. 定位、范围与资料卡

| 项目 | 本次依据 |
| --- | --- |
| 仓库 | [KKKKhazix/agent-autoloop](https://github.com/KKKKhazix/agent-autoloop) |
| 固定版本 | `288a97ea4e46eefcad5c5b80a6552b061310b291`，抓取时默认分支 main |
| 快照提交时间 | 2026-11-07 21:41:30 +08:00 |
| 研究日期 | 2026-11-08（Asia/Shanghai） |
| 深度 | 标准研究；官方文档 + 核心源码 + 测试文件组织核对；未执行项目测试或真实业务 |
| 产品范围 | 本仓库的 kernel、host、protocol、worker、内置插件及 CLI；不包含 Agent CLI 自身实现与模型服务 |
| 技术与许可证 | TypeScript / Node.js ≥24；Node 内置 SQLite；MIT。依据 [package.json](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/package.json)、[LICENSE](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/LICENSE) |
| 文档版本 | 同一 commit 的 README、SECURITY、docs/protocol.md、docs/plugins.md；无独立文档版本号 |

它处于 Agent CLI 的上层编排位置：模型推理、工具调用、浏览器能力由实际 Agent 及其环境提供；中台提供任务与人机交互的生命周期。官方定位见 [README.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/README.md)。

## 2. 问题与价值

| 痛点 | 实现机制 | 价值与边界 |
| --- | --- | --- |
| 人需要守着终端不断追问进展 | 事件与 cron 触发规则，Worker 自动领取 | 把触发和跟进交给中台；业务能力仍依赖 Agent |
| 等待人工回复时 Agent 长时间占用 | 本轮提交 ask 后结束，卡片存储，回答再排一轮 | 等待本身无 Agent 进程和模型调用；Hub 与通道仍运行 |
| 网络中断、重复提交、进程重启 | claim 幂等、回执去重、本地运行文件、SQLite 事务 | 避免部分重复调度；不能因此保证外部业务副作用恰好一次 |
| 同一事项短时间来了多条消息 | 同规则、同 lane 的 queued run 合并事件 | 降低碎片调用；不是将运行中进程实时注入新消息 |
| Agent 结果无法驱动下一步 | 最终回复中的结构化 receipt | 统一 ask、notice、resolve、later、events，附带格式修复机制 |

直接依据：[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L183-L253)、[worker/contract.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/contract.ts)、[worker/worker.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/worker.ts)。

## 3. 能力与边界

| 能力 | 实现方式与核对结果 | 限制 |
| --- | --- | --- |
| 事件接入 | 原生 HTTP/CLI 入口；GitHub/GitLab source 插件翻译与验签 | Webhook 的网络可达性要自行配置；插件不是隔离进程 |
| 定时、复查 | cron 与持久化 timers，由 Host 注入时间并唤醒内核 | 调度与任务效果未实测 |
| 并发与事项串行 | claimNext 按 worker 可用 Agent、group、lane、parallel 筛选 | 无 parallel 时 lane 为空；配置 parallel 才按 subject 分事项 |
| Agent 接入 | Claude、Codex、ACP、DSH、command；适配器输出 argv 并解析结果 | 通用 command 不天然提供会话续接、权限沙箱和 usage |
| 人工决策 | 卡片持久化，通道领取/投递/更新，回答生成新事件 | askFirst 是提示词要求，不是独立强制审批网关 |
| 热更新与追溯 | 规则校验后生效；无效配置沿用已有规则；why 关联事实 | 历史、投影和运行文件存在磁盘管理成本 |
| 自动交付 | delivery 作为 Agent 适配器接入；跟踪 PR 审查、检查、合并与部署 | 是有副作用的可选插件，采用前需核对 GitHub 权限与项目 CI |
| 用量统计 | 适配器读 usage，Worker 累计并在回执提交，状态查询统计 | 依赖 CLI 提供；cost 与 token 有独立缺失口径，不保证所有插件完整 |

证据：[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L305-L336)、[host/runtime.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/runtime.ts#L117-L158)、[plugins/codex/agent.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/codex/agent.ts)、[plugins/command/agent.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/command/agent.ts)、[plugins/delivery/agent.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/delivery/agent.ts)、[plugins/delivery/delivery.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/delivery/delivery.ts)、[host/state.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/state.ts)。

## 4. 总体架构

[打开完整架构图（HTML）](assets/architecture.html)。图按源码重绘；箭头是逻辑关系，HTTP 请求统一经 Host 进入内核。Source 的不同入口、Agent 的不同实现与通道的不同厂商分别归并为一组，delivery 归入 Agent 插件，CLI/MCP 归入人工交互入口；不展开安装器、升级器、备份工具和 CI。

```mermaid
flowchart LR
    E[外部事件 / Webhook / CLI] --> H[Host：HTTP、时钟、配置、插件加载]
    R[rules.json：可信路由与权限] --> H
    H --> K[Kernel：规则、排队、回执、卡片、定时]
    K --> D[(SQLite：事实日志 + 状态投影)]
    W[Worker：拉取、心跳、进程恢复] -->|领取 / started / result| H
    W --> A[Agent 插件 → Claude / Codex / ACP / command / delivery]
    A -->|最终回复与 usage| W
    K -. 待投递卡片，经 HTTP .-> C[通道插件：桌面 / 飞书 / Webhook]
    C --> U[用户：消息卡片 / CLI / MCP / 回答页]
    U -->|回答，经相应入口| H
```

| 组件 | 职责与源码导航 |
| --- | --- |
| Host | `host/up.ts` 装配 Hub、Worker、Channels；`http.ts` 适配 Node HTTP；`server.ts` 处理时钟、长轮询唤醒、规则监视和 Webhook 适配；`runtime.ts` 接数据库与内核 |
| Kernel | `decide.ts` 根据当前投影、输入、显式时间与环境生成事实；`evolve.ts` 应用事实更新投影；`store.ts` 事务提交与重建；`http.ts` 定义协议行为 |
| Protocol | `client.ts` 提供客户端；`validate.ts`、`rules.ts`、schema 校验事件、回执与配置；`job.ts` 生成任务上下文 |
| Worker | `worker.ts` 拉取任务、持久化本地 entry、启动 detached 子进程、提交结果；`contract.ts` 构造提示词与解析 receipt；`usage.ts` 处理会话累计用量差值 |
| 插件 | source 将外部消息变为事件；agent 构造命令并读取输出；channel 投递与更新卡片；安装目录的同名插件覆盖内置实现 |
| 持久化 | `~/.agent-autoloop/hub.db` 保存事实与投影；Worker 在自身 HOME 的 `worker/runs` 保存每轮资料与进程结果，在 `worker/usage` 保存会话用量基线 |

默认 `up` 将 Hub、Worker、Channels 装配在一个 Node 进程中，Agent 是独立子进程；也可按配置分角色部署，Worker 主动连接 Hub，不要求 Hub 反连 Worker。架构图中的框不是九个微服务。SQLite 在 Hub 主机上；当前源码不构成多 Hub 共享写入的集群方案。

证据：[host/up.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/up.ts)、[host/server.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/server.ts)、[host/runtime.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/runtime.ts)、[host/plugins.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/plugins.ts)、[kernel/store.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/store.ts)。

## 5. 代表性执行路径：GitHub 事件 → 提问 → 人回答 → 继续

[查看核心执行流程图（HTML）](assets/core-flow.html)。图中展示 GitHub 事件触发后，Agent 提问退出、卡片等待人工回答、随后续接原会话的完整闭环，以及失败退避与失联处理的侧支。

1. GitHub Webhook 到达 Host。`adaptWebhook` 根据本地 source 配置加载插件；`plugins/github/source.ts` 验证 HMAC，将 payload 转换为 id、type、subject、summary、detail、link。
2. 协议入口调用 `execute`，在事务中执行 `decide → ingest`：按 source + id 去重，匹配规则，按 rule + lane 合并排队事件。被暂停规则记录跳过，不在恢复后补跑事件。
3. Worker 长轮询领取。`claimNext` 检查 worker 可运行的 Agent、时间、group 并发与 lane 互斥；重复 claim 返回已领取的执行。任务包含固定规则、上下文、token 和可恢复的 session。
4. Worker 先保存 entry、`context.json`，再构造 prompt 并启动 Agent。Codex 插件构造 `codex exec [resume] --json`，把 access 映射到 sandbox；标准输出解析出最终消息、thread 与用量。
5. Agent 最终回复携带 ask。Worker 校验 receipt，调用 result；`finish → applyReceipt` 将本轮标记完成并创建 open 卡片。这里是“本轮已结束、卡片仍等待”，而不是一个 Agent 进程一直阻塞。
6. Channel 主动领取待投递卡片并发送，记录原消息引用和版本；用户经通道、CLI/MCP 或授权回答页提交决定。
7. `answer` 校验卡片与回答权限，写入 `card.answered` 事件，将卡片置为 decided，按原规则重新 enqueue；Agent 未改变时携带原 session。
8. 新一轮 Worker 读取 answers 与上下文，尝试续接会话；完成后，相关 decided 卡片变为 done。若会话尚未启动就续接失败，Worker 才尝试新会话；已经开始执行的失败交给重试处理。

```mermaid
sequenceDiagram
    participant G as GitHub
    participant H as Host / Kernel
    participant W as Worker
    participant A as Agent CLI
    participant C as Channel / 用户
    G->>H: 已验签事件
    H->>H: 去重、匹配、queued、事务提交
    W->>H: work（claim）
    H-->>W: Job + context + session
    W->>A: 启动一轮
    A-->>W: 最终消息 + ask + usage，进程结束
    W->>H: result
    H->>H: run 完成，卡片 open
    C->>H: 领取并投递卡片
    C->>H: answer
    H->>H: card.answered + 新 queued run
    W->>H: work
    H-->>W: Job + answers + 原 session
    W->>A: resume 继续执行
```

路径证据：[host/server.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/server.ts#L57-L68)、[plugins/github/source.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/github/source.ts)、[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L183-L253)、[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L447-L513)、[worker/worker.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/worker.ts#L317-L420)、[plugins/codex/agent.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/codex/agent.ts)。

核心状态包括 events（触发）、runs（一次调度及其重试）、cards（问题与决定）、timers（未来复查）、deliveries（通道投递）、facts（事实序列）、projections（可重建查询状态）。卡片的 open / decided / done 与 run 的 queued / claimed / done 是不同生命周期。

## 6. 关键设计与取舍

### 6.1 决策与副作用分离，事实日志与投影同事务

`decide(view, input, now, env)` 不自己获取当前时间与随机数；Host 注入现实环境。`commitLatest` 先获得写锁并读取最新视图，再追加事实并 evolve，失败回滚。Host 使用 WAL + synchronous=FULL。投影按格式指纹复用，格式改变则重放日志。

收益是行为可复现、故障可解释，投影可重建；代价是日志持续增长、升级可能触发全量重建、SQLite 写路径受单机约束。“零运行时第三方依赖”可由 package.json 核对，但不表示没有 Node、Git、Agent CLI 和通知工具等外部前提。也不宜把整个 kernel 描述成完全无 I/O：其中的 store/evolve 直接使用 SQLite。依据 [kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L72-L89)、[kernel/store.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/store.ts)、[host/runtime.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/host/runtime.ts#L38-L103)。

### 6.2 等待由持久化状态承担

ask 与 later 将“等人/等时间”转为数据库状态，而非长寿命推理进程；回答或到期再创建一轮。收益是等待无推理消耗、可跨进程恢复；代价是必须依赖 CLI session 恢复、上下文文件与业务现状复核。通用 command 插件没有同等级的原生会话恢复能力。依据 [kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L395-L444)、[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L478-L513)、[worker/worker.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/worker.ts)。

### 6.3 恢复、幂等与受限循环

事件按 source/id 去重；claim 与相同 result 可重放，冲突结果拒收；Worker 将结果先保存在磁盘、得到 Hub 确认后才收尾。失败按 5 分钟起、倍增至 60 分钟上限的退避重排，累计 10 次失败停止自动重试。receipt 格式错误在有会话时最多尝试两次重写；这是提示 Agent 只重写的约定，仍应依赖沙箱控制工具权限。

Worker 失联且执行结果不明时，内核可将 claimed 标成 unknown 并提醒用户，不直接当作安全重做。

Agent 派生事件的 hops 由内核累加，人工回答与 timer 继承链路深度，超过 8 层记录但不继续派发。这约束事件递归，不限制单轮 Agent 内部工具循环。Hub 的去重不能消除“外部操作成功、Agent 在回执前崩溃”导致的业务重复，接入支付、发信、合并等动作时仍需业务幂等。依据 [kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L225-L253)、[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L350-L393)、[kernel/decide.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/kernel/decide.ts#L447-L476)、[worker/worker.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/worker.ts#L374-L420)。

### 6.4 本地规则是控制面，外部文字是数据面

路由、cwd、skill、access 由可信规则决定；事件正文放 context 文件，不直接拼入控制提示词。可以降低直接注入路由与权限的风险，但 Agent 仍读取不可信文字。`askFirst` 仅提示词，`access` 由具体插件与 Agent 沙箱落实，command 不替任意程序限制权限；本地插件是受信代码，与 Hub 共用系统账号/进程环境时没有插件级隔离。依据 [worker/contract.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/worker/contract.ts)、[plugins/codex/agent.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/plugins/codex/agent.ts)、[SECURITY.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/SECURITY.md)。

## 7. 适用场景

| 场景 | 判断 | 条件 |
| --- | --- | --- |
| 日报、巡检、Issue 跟进、个人提醒 | 适合先试点 | 本地 CLI 可用，规则和数据范围明确，允许异步跟进 |
| 需要几小时或几天后再继续的 Agent 流程 | 有条件适合 | session 能恢复，外部动作可回读，过期上下文会重新核实 |
| 小团队 PR 审查与交付 | 有条件适合 | 单独配置 delivery、GitHub 权限、CI 和健康版本识别；先做隔离验证 |
| 企业强审批、多租户、共享敏感数据 | 不宜直接采用为完整平台 | 需补齐身份隔离、强制授权、数据边界和审计保留策略 |
| 高吞吐、多 Hub 高可用集群 | 未确认，需专项设计 | 当前核对的是单机 SQLite 与主动拉取 Worker；未找到完整集群协调/共识实现 |

这些判断来自以上结构与安全边界，不含吞吐、质量或生产可靠性实测。

## 8. 优点、局限与成熟度

- 优点：Hub 不绑定模型 SDK；命令行适配成本低。事实日志、事务投影、幂等协议与 Worker 磁盘恢复共同覆盖多种中断边界。receipt 将人工决策、延迟复查与事件续流统一起来。
- 局限：依赖不同 CLI 输出格式与续接语义；插件权限差异大。askFirst 不能提供强制审批保证；同一系统账号下的数据并未自动隔离。历史持续增长及重建耗时需要维护策略。
- 维护观察（2026-11-08）：快照最近提交为插件文档改进；仓库具有 tests、sim 和多系统 CI 定义，覆盖卡片、会话、投影、并发写入与故障模拟等主题。仅检查测试文件组织，未执行、未确认当前远程 CI 结果、维护者响应速度及发布稳定性。
- README 的性能数字和真实渠道验证描述属于作者声明；本报告不复用为本地测量结果，不将模拟通道测试当成真实账号闭环。

依据 [tests/worker.test.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/tests/worker.test.ts)、[tests/resume-thread.test.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/tests/resume-thread.test.ts)、[tests/projection.test.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/tests/projection.test.ts)、[tests/hops.test.ts](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/tests/hops.test.ts)、[sim/](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/sim/)、[.github/workflows/](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/.github/workflows/)、[SECURITY.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/SECURITY.md)。

## 9. 上手路径与验证情况

官方最小路径：准备 Node ≥24、Git 和已登录的 Agent CLI → 按 INSTALL 安装 Release → 配置 rules/config → `agent-autoloop check` → `agent-autoloop try` → 回答卡片 → `status` 与 `why` 核对续接结果。这里只描述官方路径，未在本机执行安装或启动。

| 核对项 | 本次结果 | 证明边界 |
| --- | --- | --- |
| 版本与许可 | 克隆公开仓库，固定完整 SHA，核对 package/LICENSE | 只对本快照负责 |
| 真实调用路径 | 已核对 source→Host→Kernel→Worker→Codex→receipt→answer→enqueue | 源码行为确认，未运行真实 CLI / 渠道 |
| 架构图 | 已生成 HTML；结构自检及源码关系复核见验证摘要 | 结构检查不能替代浏览器视觉验收 |
| 项目运行与测试 | 未执行；当前默认 Node v22.20.0，低于声明要求 | 不安装依赖，不启动中台，不验证性能或业务效果 |
| 模型用量机制 | 已定位 `plugins/codex/agent.ts`、`worker/usage.ts`、`finish` 与 `host/state.ts` | 重写/多轮统计有实现；实际模型取决于 rules 与 CLI 配置，未发生模型调用 |

用量记录链：CLI usage → Worker entry 与 session baseline → result.usage → hub.db 的 runs 投影/事实日志 → 状态汇总。通用 command 输出不提供 usage；Codex token 可解析但此插件没有直接产生 cost，其他适配器覆盖需逐项核实。本次未查用户运行数据库，也没有模型 E2E，因此不存在可报告的实测模型 token、费用或 E2E 耗时。

本研究仓库中央路由查询返回“当前 checkout 未登记可识别的 origin”；本次按仓库自身研究约定保存报告，未创建中央项目卡，也未进行环境与部署操作。

## 10. 结论、借鉴与未决问题

建议借鉴其“确定性决策 + 事务事实日志 + 可重建投影”“一轮后退出、回答后恢复”“结构化回执驱动下一步”三部分。若要试用，从只读巡检或本地报告开始，核对 session、重试和用量，再引入有副作用动作。

采用判断仍取决于三项实证：目标 Agent 版本能否稳定续接并完整报告 usage；目标通知通道能否完成真实投递/回答/更新；外部操作在崩溃与重试下是否具备业务幂等。若需求要求未经批准绝不执行、租户间强隔离或多节点高可用，当前研究不足以支持直接落地。

## 资料与产物

- [README.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/README.md) · [INSTALL.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/INSTALL.md) · [SECURITY.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/SECURITY.md)
- [docs/protocol.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/docs/protocol.md) · [docs/plugins.md](https://github.com/KKKKhazix/agent-autoloop/blob/288a97ea4e46eefcad5c5b80a6552b061310b291/docs/plugins.md)
- [架构图](assets/architecture.html) · [核心执行流程图](assets/core-flow.html) · [验证摘要](validation.md) · [研究总索引](../INDEX.md)
