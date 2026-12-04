---
title: "Paperclip 与 Multica：任务治理与本地协作比较"
pubDatetime: 2026-10-12T17:23:04+08:00
description: "需要组织、负责人、预算、依赖成功和审查策略时，优先验证 Paperclip；需要人和 Agent 围绕 issue / comment / squad 协作，并使用本地目录与 task worktree 时，优先验证 Multica。两者都需要实际 worker；平台能力与模型效果应分开判断。"
tags: ["comparison"]
---

# Paperclip 与 Multica：任务治理与本地协作比较

需要组织、负责人、预算、依赖成功和审查策略时，优先验证 Paperclip；需要人和 Agent 围绕 issue / comment / squad 协作，并使用本地目录与 task worktree 时，优先验证 Multica。两者都需要实际 worker；平台能力与模型效果应分开判断。

## 1. 比较目标与口径

目标：选择多 Agent 团队的控制平面。默认优先因素是任务路由、并发准入、上下文交接、文件隔离、验收与恢复；不假定组织图就是执行依赖图。研究日期：2026-10-10。

| 候选 / 报告 | 固定 commit | 范围 |
| --- | --- | --- |
| [Paperclip](../../research/paperclipai--paperclip/README.md) | `e4b39da6f6304c18d40dff13a5c7d224b3bf50fd` | issue / heartbeat / adapter / review / continuation |
| [Multica](../../research/multica-ai--multica/README.md) | `fbd3470eacc1a643f101d703875fb59a019facf7` | comment / task / daemon / execenv / lifecycle |

## 2. 定位、问题与覆盖范围

| 维度 | Paperclip | Multica | 对选择的影响 |
| --- | --- | --- | --- |
| 优先问题 | Agent 组织与任务交付治理 | 人与 Agent 协作、本地执行 | 分别验证治理链或协作链 |
| 用户界面概念 | Company、goal、project、agent、issue、review | Workspace、issue、comment、squad、runtime | 概念相似不表示状态契约相同 |
| 共同范围 | 任务持久状态、worker 路由、运行记录、上下文 | 同左 | 可用同一仓库任务比较接入成本 |
| 独有重点 | review / return assignee、continuation 来源与准入 | mention 优先级、daemon、dirty snapshot worktree | 按所需的关键控制路径选择 |

## 3. 架构与核心流程差异

| 维度 | Paperclip | Multica | 取舍 |
| --- | --- | --- | --- |
| 输入路由 | Issue / 事件 → heartbeat wakeup | Comment / mention / owner → queued task | 都应验重复事件，不能假设每条消息都立即执行 |
| 运行领取 | agent queued run → executeRun → adapter / native 条件分流 | SQL claim → runtime 在线 / 同 agent-issue 准入 → daemon | server 准入与实际 worker 状态需对账 |
| 执行环境 | adapter / workspace 政策，worker 负责具体执行 | 本地 daemon + in-place 互斥 / task worktree | worktree 更明确仍需合并验收 |
| 持久状态 | PostgreSQL 的组织 / issue / run / cost | PostgreSQL 的 issue / task / events + daemon | 持久 DB 不代表外部效果事务化 |

直接证据：[Paperclip E4–E8](../../research/paperclipai--paperclip/evidence.md#e4)、[Multica E4–E12](../../research/multica-ai--multica/evidence.md#e4)。一致粒度图：[Paperclip](../../research/paperclipai--paperclip/assets/architecture.html) · [Multica](../../research/multica-ai--multica/assets/architecture.html)。

## 4. 核心能力对照

| 共同需求 | Paperclip | Multica | 差异与影响 |
| --- | --- | --- | --- |
| 防止重复并行 | wakeup 合并、排队、owner / 执行准入 | 同 agent / issue active task、runtime 约束与 SKIP LOCKED | 两者均需测试 worker 失联及重复事件 |
| 上下文交接 | 冷 / 热 continuation envelope、评论增量、来源与 owner 验证 | claim briefing、issue 必读、评论按需展开、provider session | “完整可获取”不等于“全部发给模型” |
| 父子 / 依赖 | blocker done + finalize 成功；父子关闭通知另有条件 | child closed 唤醒父 assignee / leader 再判断 | 通知与成功解锁不能混用 |
| Review / 返工 | 实现 reviewer、approve / changes、return assignee、有限循环 | in_review 是 started；本次范围未确认同等强 reviewer gate | 强验收场景 Paperclip 有更直接源码依据；仍需实测 |
| 文件隔离 | 取决于 adapter / workspace 的实际路径 | task worktree 或 in-place 目录锁有直接实现 | 不可把所有 worker 默认都当独立分支 / OS 沙箱 |
| 人机回答 | 原生 continuation 递送或幂等 wakeup | 评论 / 路由支持后续协作；同等专用续跑契约未确认 | 需要挂起 / 恢复时验证真实 UI / API |
| 成本 / 治理 | 预算基于用量报告，存在延迟 | 此次未对照完整计费 / budget enforcement | 不能把未知判成不支持或零分 |

证据：[P E5](../../research/paperclipai--paperclip/evidence.md#e5)、[P E9–E14](../../research/paperclipai--paperclip/evidence.md#e9)、[M E6](../../research/multica-ai--multica/evidence.md#e6)、[M E10–E15](../../research/multica-ai--multica/evidence.md#e10)。Multica “未确认”检索范围是 comment、squad briefing、issue wakeup、daemon 与 lifecycle 文档，并非对整个仓库证明不存在该能力。

## 5. 优缺点、成本与成熟度

| 候选 | 收益 | 代价与硬条件 |
| --- | --- | --- |
| Paperclip | 组织事实与 issue 治理较明确，续跑与审查分支有直接实现 | Node / UI / DB / adapter 的部署和兼容；native runner opt-in；报告式预算不是精确实时限额 |
| Multica | 本地执行环境、squad / comment 路由与 task worktree 明确 | server / UI / DB / daemon / provider 对账，分支合并与审查语义；附加许可条件 |

Paperclip 是 MIT。Multica 的许可证含第三方 hosted、商业嵌入和品牌保留条件，单组织内部使用与对外服务的条件不同；见[直接 LICENSE](../../research/multica-ai--multica/evidence.md#e2)。这会影响产品交付，不是技术评分。

历史启动和试验不代替当前固定版本的可靠性结论。维护信号采用本次源码与声明，不报告最新线上状态。

## 6. 场景选择矩阵

| 场景 / 约束 | 优先候选 | 理由 | 前提 / 未知 |
| --- | --- | --- | --- |
| 长期 Agent 组织与目标管理 | Paperclip | company / goal / owner / run 事实链 | 验证真实组织与 adapter 接入 |
| 强依赖成功与审查 / 有限返工 | Paperclip | 有明确策略与状态门禁实现 | 测 reviewer、changes、预算耗尽与升级 |
| 人参与的评论式编码协作 | Multica | squad、mention、本地 daemon 路径 | 标准 mention、避免双派发、leader 验收 |
| 同仓库多任务独立 branch | Multica 优先验证 execenv | task worktree 复制 dirty snapshot | 测冲突、基线、回收和结果合并；Paperclip adapter 也应单独核验 |
| 对外托管 / 商业产品嵌入 | 按许可与产品需求筛选 | Multica 有商业许可条件，Paperclip MIT | 确定实际交付范围和依赖许可 |
| 需要模型自动 DAG | 考虑 Raven 另层集成 | 两平台的组织 / issue 状态不等同 DAG runtime | 集成未确认，先做协议样例与强验收 |

## 7. 比较验证

本次只在固定源码核对对称主链及失败 / 状态条件，没有相同 worker / 模型 / 工具权限 / 提示 / 预算的对照运行。

| 历史材料 | 可复用信息 | 不可推导 |
| --- | --- | --- |
| [Paperclip 317 启动摘要](../../research/paperclipai--paperclip/historical-startup.md) | 当时环境与静态资源检查 | e4 的实际交付、今天在线或模型成功 |
| [Multica 三队实测](../../research/multica-ai--multica/historical-pilot.md) | 协作记录、返工与场景验收经验 | fbd 的框架性能、独立 reviewer 通过或两框架排名 |
| [旧比较](prior-comparison.md) | 先前问题与分析思路 | 未按本次固定证据复核的产品结论 |

[统一验证摘要](../../research/consolidation-2026-10-10/validation.md)记录文档、图表、源码和历史材料的验证范围。

## 8. 选择建议与未决问题

组织与交付政策是主要约束时优先验证 Paperclip；本地协作与工作目录是主要约束时优先验证 Multica。若要求两者都有，先做一个端到端样例核对 adapter、owner、context、branch、review 和 failure，不根据 UI 概念相似就认定可互换。

会改变选择的未知项是失联与重启后的重复执行、实际权限、冲突结果交付、独立审查及成本约束。下一轮应在同一小仓库任务中故障注入并记录实际阶段状态；模型、输入、权限、预算和次数对齐后再比较效果。
