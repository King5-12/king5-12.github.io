---
title: "六项目研究整理与深度审查记录（2026-10-10）"
description: "对 Codex、Pi、nanobot、Raven、Paperclip、Multica 六大 Agent 项目的统一质量审查与关键失败边界汇总。"
tags: ["Agent 运行时", "多 Agent 编排与工作台"]
date: "2026-10-10"
---

# 六项目研究整理与深度审查记录

六个项目都已整理为可独立阅读的标准报告，并补齐共同维度的源码证据。Raven、Paperclip 的旧长篇分析保留；Pi、nanobot、Codex 的专题成果扩展为单项目报告；Multica 的历史实测独立归档。

入口：[六项目总览与场景矩阵](/comparisons/agent-systems-landscape/) · [研究总览](/research/)。

## 原成果评估与本次补足

| 项目 | 原材料与深度判断 | 实质缺口 | 本次处理 / 报告 |
| --- | --- | --- | --- |
| Codex | 上下文笔记与三项目比较，专题已有实现细节 | 缺独立定位、执行准入、进程生命周期、范围与验收 | [标准报告](/research/openai--codex/)：补 turn → tools → orchestrator 主链、权限与默认记忆开关 |
| Pi | 上下文 / workspace 深入，另有对比 | core / coding-agent / durable 易混淆，失败与安全边界不齐 | [标准报告](/research/earendil-works--pi/)：补装配入口、工具批次、错误停止、实验持久性和 MCP 版本核对 |
| nanobot | 跨项目比较较深入，无完整单项目入口 | 缺 gateway → bus → loop → runner、调度与恢复状态 | [标准报告](/research/hkuds--nanobot/)：补应用装配、checkpoint / Dream / 权限和工具并发隔离验证 |
| Raven | 原聊天长篇分析和图较完整 | 研究未集中保存；强验收、确认降级、普通 DAG 恢复需显式复核 | [标准报告](/research/evermind-ai--raven/)：保留原分析 / 原图，补 judge 失败开放的源码与隔离验证 |
| Paperclip | 原长篇研究与平台对比较完整 | 缺统一十项入口；研究版本与后续启动版本发生漂移 | [标准报告](/research/paperclipai--paperclip/)：固定 e4，补依赖成功、review、continuation、native opt-in；317 启动分开 |
| Multica | 有与 Paperclip 的对比及早期三队实测 | 缺评论到 daemon 的完整链、隔离 / 状态 / 许可细节 | [标准报告](/research/multica-ai--multica/)：补 SQL claim、目录锁 / worktree、in_review 边界和附加许可条件 |

这是一份内容质量审查，不用篇幅或分数代替研究深度。旧研究的已有细节得到复用；补研究集中在会影响采用判断的直接实现、调用者和失败路径。

## 补研究中影响选择的新边界

| 发现 | 对采用的影响 |
| --- | --- |
| Raven judge 超时 / 异常 / 无判定放行 | 默认路径不能充当强验收；需独立确定性检查 |
| Raven 普通 DAG 对账 interrupted | 状态可读不等于进程重启后自动恢复工作流 |
| Pi durable 是单独实验模块 | 默认 coding session 恢复不等于副作用持久重放 |
| nanobot 进程内 bus / 未完成工具中断对账 | 需分别评估排队可靠性和外部副作用补偿 |
| Codex memories 默认特性关闭 | 源码机制不能推导当前产品已启用 |
| Paperclip blocker 成功与 child closed 通知不同 | 任务取消不能混作依赖成功 |
| Multica in_review 属 started | 看板状态不能证明独立 review 通过 |
| Multica 许可包含附加条件 | 内部使用、第三方 hosted、商业嵌入和品牌去除条件不同 |

## 本次验证与未决事项

本次完成固定源码核对、主链和关键分支交叉阅读、六个标准库隔离行为用例、七张新图的技能自检与本地渲染，以及文档 / 索引 / 版本检查。

没有重新安装六项目依赖、启动应用服务、调用付费模型或操作原研究工作区。未决问题集中在目标环境中的实际任务效果、模型 / adapter 兼容、强隔离、worker 失联、重复事件、进程重启、文件冲突与最终审查。选择具体业务场景后，应使用共同小任务、明确验收命令和故障注入取得可比数据。

## 阅读顺序

先读[六项目总览](/comparisons/agent-systems-landscape/)，再按需要读[执行内核专项](/comparisons/agent-runtime-foundations/)或[控制平面专项](/comparisons/agent-team-orchestration/)，最后进入单项目报告。
