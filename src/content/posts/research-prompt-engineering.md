---
title: "提示词研究与收藏"
pubDatetime: 2026-12-01T15:40:44+08:00
description: "复制对应的提示词代码块，把 {{变量}} 替换成手头资料、目标和约束。每条附适用任务和出处，便于选用和回查。"
tags: ["research"]
---

# 提示词研究与收藏

复制对应的提示词代码块，把 `{{变量}}` 替换成手头资料、目标和约束。每条附适用任务和出处，便于选用和回查。

## 按任务查找

| 场景 | 提示词 |
| --- | --- |
| 问题诊断、方案评审与工程复盘 | [10 条提示词](diagnosis-review-retrospective.md) |
| 软件研发 | [先研究，再计划和实现](x-engineering-product-agent.md#先研究再计划和实现)、[对照验证分支行为](x-engineering-product-agent.md#对照验证分支行为)、[X 研发案例](x-prompt-case-studies.md#程序研发) |
| 产品设计 | [需求访谈](x-engineering-product-agent.md#需求访谈)、[核心用户路径原型](x-engineering-product-agent.md#核心用户路径原型)、[沿用设计系统](x-engineering-product-agent.md#沿用设计系统)、[X 产品设计案例](x-prompt-case-studies.md#产品设计) |
| Agent 设计 | [设计最小可控的 Agent](x-engineering-product-agent.md#设计最小可控的-agent)、[编写 Agent 评测用例](x-engineering-product-agent.md#编写-agent-评测用例)、[定位 Agent 输出偏差](x-engineering-product-agent.md#定位-agent-输出偏差)、[X Agent 设计案例](x-prompt-case-studies.md#agent-设计) |
| 商业机会与决策 | [商机雷达](grok-bot-goan999999.md#1-商机雷达)、[认知挑战者](grok-bot-goan999999.md#2-认知挑战者)、[决策压力测试](grok-bot-goan999999.md#5-决策压力测试) |
| 计划与学习 | [目标倒推器](grok-bot-goan999999.md#3-目标倒推器)、[顶级专家分身](grok-bot-goan999999.md#4-顶级专家分身)、[极速学习教练](grok-bot-goan999999.md#7-极速学习教练) |
| 流程与资料 | [AI 系统设计师](grok-bot-goan999999.md#6-ai-系统设计师)、[信息炼金师](grok-bot-goan999999.md#8-信息炼金师)、[一手资料核查](general.md#一手资料核查)、[会议待办提取](general.md#会议待办提取) |
| 工程与评审 | [代码调用链阅读](general.md#代码调用链阅读)、[双候选答案评审](general.md#双候选答案评审) |
| 写作与创作 | [面向读者改写](general.md#面向读者改写)、[产品场景图生成](general.md#产品场景图生成) |
| 把目标喊大、逼出架构级改法 | [土豆姐 22 条：先把目标喊大](poteto-22-prompts.md#一先把目标喊大逼它换思路) |
| 动手前先对齐理解 | [土豆姐 22 条：动手前先对齐理解](poteto-22-prompts.md#二动手前先对齐理解) |
| 把日常重复的活交出去 | [土豆姐 22 条：四步把日常重复的活交出去](poteto-22-prompts.md#三四步把日常重复的活交出去) |
| 先跑原型再拍板 | [土豆姐 22 条：先跑出几个能用的原型](poteto-22-prompts.md#四先跑出几个能用的原型再拍板) |
| 用实测证据验收修复与迁移 | [土豆姐 22 条：不听已经修好了要实测证据](poteto-22-prompts.md#五不听已经修好了要实测证据) |
| 把同类错误焊进硬规矩 | [土豆姐 22 条：同一类错不要骂第二遍](poteto-22-prompts.md#六同一类错不要骂第二遍把它焊进硬规矩) |

## 来源

- [问题诊断、方案评审与工程复盘](diagnosis-review-retrospective.md)收录用户提供的 10 条提示词。
- [X 提示词案例](x-prompt-case-studies.md)收录 6 条作者公开的完整提示词，附使用任务、实际产出或使用记录，以及可复制的中文模板。
- [X 上的研发、产品与 Agent 设计](x-engineering-product-agent.md)收录 8 篇帖子及对应模板，附作者原帖和配套资料。
- [@goan999999 的 8 条 Grok Bot 提示词](grok-bot-goan999999.md)按串文原顺序收录，逐条链接到作者回复，正文为可复制的改写模板。
- [6 类通用模板](general.md)根据公开方法和本仓库常见任务编写，文档中标注参考来源。
- [土豆姐 22 条提示词](poteto-22-prompts.md)据 [Leo / @double_burger_2 的整理帖](https://x.com/double_burger_2/status/2127323678656618631) 做成 2026-12-01 导读改写模板，材料来自 Lauren Tan（[@poteto](https://x.com/poteto)）公开内容；阅读版见 [HTML](assets/22-ai-prompts.html)。

## 收录与验证

新增条目应写清任务、所需输入、预期输出和出处。优先收录可替换变量、有明确使用场景、能判断输出质量的提示词。同一提示词的变体放在原条目下，说明面向的模型或场景差异。

2026-11-16 已核对引用来源。各模板的模型表现待实测。后续运行时，可在条目下记录模型版本、测试输入、验收结果和失败样例。

[返回研究总索引](../INDEX.md)
