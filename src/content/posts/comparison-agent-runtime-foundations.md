---
title: "Pi、nanobot、Codex：内核装配与执行治理比较"
pubDatetime: 2026-10-12T17:23:04+08:00
description: "自建可组合 loop 优先研究 Pi；希望尽快拥有个人助手应用优先研究 nanobot；直接执行仓库任务、需要命令生命周期和权限准入优先验证 Codex。三者都有模型工具循环，但默认交付的宿主能力差别大。"
tags: ["comparison"]
---

# Pi、nanobot、Codex：内核装配与执行治理比较

自建可组合 loop 优先研究 Pi；希望尽快拥有个人助手应用优先研究 nanobot；直接执行仓库任务、需要命令生命周期和权限准入优先验证 Codex。三者都有模型工具循环，但默认交付的宿主能力差别大。

## 1. 比较目标与口径

决策问题是选择自建 Agent 的参考基础，或选择实际运行宿主。默认看重入口、上下文、工具、状态、权限和恢复，不假设已有渠道 / 沙箱 / 调度服务。研究日期：2026-10-10；仅源码比较和少量隔离验证。

| 项目 / 报告 | 固定 commit | 范围 |
| --- | --- | --- |
| [Pi](../../research/earendil-works--pi/README.md) | `1cedd32724abfcb0915f76cc61b6827e2c16dbad` | core 与 coding-agent 分开；durable 单列 |
| [nanobot](../../research/HKUDS--nanobot/README.md) | `5c71b87a3ff5dca6f8467799dcb6427254fc7df3` | gateway、loop、runner 与 memory |
| [Codex](../../research/openai--codex/README.md) | `82e70121f86bc1f6fea7f2bb7bbc169d259b3c6b` | 公开 CLI / runtime / SDK，不等于全部产品 |

## 2. 定位、问题与覆盖范围

| 维度 | Pi | nanobot | Codex |
| --- | --- | --- | --- |
| 优先问题 | 组合内核与扩展编码体验 | 多渠道持续个人助手 | 受控编码任务运行 |
| 默认应用装配 | coding-agent 有 CLI、工具与会话；core 不包这些默认 | gateway 有渠道、记忆、后台调度装配 | turn / 工具 / 交互进程 / 宿主策略 |
| 共同范围 | 模型、工具、上下文转换和历史 | 同左 | 同左 |
| 独有重点 | 扩展 hooks、分支日志 | identity / memory / Dream、cron / heartbeat | 执行准入、沙箱选择、PTY / polling |

依据分别为 [Pi E3–E9](../../research/earendil-works--pi/evidence.md#e3)、[N E4–E9](../../research/HKUDS--nanobot/evidence.md#e4)、[C E3–E9](../../research/openai--codex/evidence.md#e3)。

## 3. 架构与核心流程差异

一致粒度的主链如下；每份单项目报告均附默认样式 HTML 与直接源码证据。

| 项目 | 入口 → 宿主 → 循环 / 执行 | 状态所有者 | 实际影响 |
| --- | --- | --- | --- |
| Pi | CLI / SDK → AgentSession → Agent core → 工具 / pi-ai | JSONL session + AgentState | 可以只复用部分层；宿主要补应用治理 |
| nanobot | channel / bus → loop 阶段 → runner → 工具 / provider | session / checkpoint / MEMORY；bus 在内存 | 持续助手装配方便，但持久 queue 与恢复需另评估 |
| Codex | exec / 宿主 → turn → tool runtime → orchestrator → 工具 | 宿主上下文、会话与进程状态 | 权限分支能进入执行层，整体宿主较复杂 |

[Pi 图](../../research/earendil-works--pi/assets/architecture.html) · [nanobot 图](../../research/HKUDS--nanobot/assets/architecture.html) · [Codex 图](../../research/openai--codex/assets/architecture.html)

## 4. 核心能力对照

| 需求 | Pi | nanobot | Codex | 采用影响 |
| --- | --- | --- | --- | --- |
| 默认工具 | core 为空，coding-agent 四类默认工具 | 按配置 / 宿主能力装配 | 按模型 / 特性 / 配置构建工具运行时 | 必须比较实际入口，不能比较抽象的“工具数量” |
| 并发 | 有 sequential 工具时批次串行，否则可并行 | 连续 safe 批次，不安全调用是屏障 | supports_parallel 读锁 / 其他独占写锁 | 依赖声明与资源隔离；均不是完整业务依赖分析 |
| 指令 / workspace | AGENTS 祖先链、cwd settings、资源各有作用域 | project 与 agent home 分开 | 项目根至 cwd、信任 / 缓存 / 预算 | 三者的 workspace 不能都解释成同一目录沙箱 |
| Skills | 元数据 + 按需正文 | always 正文 + 其他 catalog | 目录预算 + 按需选择 / 激活 | 声明、发现、激活和占用预算分开评估 |
| 长期记忆 | 普通 core / session 不等于长期知识库 | MEMORY + archive / Dream | 多阶段 consolidation，但此快照默认特性关闭 | 明确运行开关与读写时点 |
| 会话恢复 | parentId / leaf / compaction 投影 | checkpoint 未完成调用标 interrupted | 宿主状态与模型投影、进程状态分开 | 历史可恢复不代表副作用恰好一次 |
| 多 Agent | 扩展 / 上层构建 | 独立 subagent session，共用 runner | child config / session；目录需自己隔离 | 不能从子代理个数推导文件隔离 |
| 权限 | 当前用户权限；扩展同进程 | workspace 限制默认 false，sandbox 需配置 | 原生审批 / 沙箱执行准入 | 强执行边界应以目标环境验证 |
| Durable | 独立 experimental、单 owner / replay-safe | checkpoint 有明确恢复边界 | 本次未证明通用 durable 工作流语义 | 必须按真实中断任务实测 |

逐行证据：工具与并发 [Pi E4–E9](../../research/earendil-works--pi/evidence.md#e4)、[N E8–E11](../../research/HKUDS--nanobot/evidence.md#e8)、[C E5–E9](../../research/openai--codex/evidence.md#e5)；资源与状态 [Pi E10–E19](../../research/earendil-works--pi/evidence.md#e10)、[N E12–E18](../../research/HKUDS--nanobot/evidence.md#e12)、[C E10–E16](../../research/openai--codex/evidence.md#e10)。

## 5. 优缺点、成本与成熟度

| 候选 | 收益 | 成本 / 局限 | 硬约束判断 |
| --- | --- | --- | --- |
| Pi | 小内核分层、上下文 hooks、日志分支 | 自建安全 / 应用层；durable 是实验模块 | 最小库场景较适配；默认强隔离不满足 |
| nanobot | 助手应用组合齐全、共享 runner | 记忆增长、默认权限、内存 bus | 可信个人助手适配；多人隔离需补足 |
| Codex | 执行策略、进程和宿主状态完整 | runtime / 协议集成与平台验证 | 编码执行适配；其他产品能力需单独查证 |

许可证分别 MIT / MIT / Apache-2.0，版本依据见单项目资料卡。本次不做 release 活跃度或模型质量的实时排名。

## 6. 场景选择矩阵

| 场景 | 优先候选 | 决定性条件 / 未知 |
| --- | --- | --- |
| 自建 runtime、已有业务 UI / 任务平台 | Pi agent-core | 应用层已有，自己承担工具权限与验收 |
| 个人渠道 bot、长期偏好、定时任务 | nanobot | 验证 gateway 长运行、memory 增长与权限 |
| 直接仓库任务与交互命令 | Codex | 验证目标工具、模型与审批策略 |
| 高度定制编码 CLI | Pi coding-agent / Codex 按扩展需求比较 | Pi hooks 灵活，Codex 执行治理完整；需目标扩展样例 |
| 研究持久副作用与恢复 | Pi durable + nanobot checkpoint 对照研究 | 不能把文档重放保证外推到所有工具 |
| 不可信多租户 | 暂不能只靠单个默认组合选择 | 操作系统、身份、远端服务及数据隔离共同验证 |

## 7. 比较验证

源码追踪覆盖入口、模型调用、工具批次、上下文与中断边界。nanobot 分组函数的并发 / 串行两个隔离用例通过；未执行统一模型下的业务任务。[验证摘要](../../research/consolidation-2026-10-10/validation.md)

旧材料保留于[原三项目比较](prior-comparison.md)、[原 Pi / nanobot 深度分析](prior-pi-nanobot-analysis.md)、[原 workspace 分析](prior-workspace-analysis.md)。其中版本、旧链接和术语按原时间阅读，新报告中的固定证据用于本次结论。

## 8. 选择建议与未决问题

以已有能力为前提：已有宿主和治理时选择可组合内核；没有个人助手应用层时验证 nanobot；要直接执行仓库任务时验证 Codex。若要求更多组织、协作和审查，继续看[六项目总览](../agent-systems-landscape/README.md)。

最优先补验的是：在同一目标仓库执行一项有明确验收命令的任务，注入工具失败、中途取消、进程重启和长历史。统一模型、权限、输入、预算与重复次数后，才可比较效果、耗时和成本。
