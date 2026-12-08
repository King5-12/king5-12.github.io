# King5-12 个人知识库与开源研究工作区：Agent 入口

本仓库是 `King5-12` 的个人技术知识库（基于 Astro Starlight，部署于 `https://king5-12.github.io`），集中沉淀开源项目研究报告、横向对比分析与常用 Prompt 提示词。使用简体中文，先给结论，再提供必要证据与限制。

## 自然语言任务的默认行为

- 用户说“帮我研究 X”“深入理解 X”或“分析 X 的架构”时，默认完成开源项目研究并保存报告到 `src/content/docs/research/<owner--repo>.md`。
- 用户说“比较 A 和 B”“A / B 有什么区别”或要求开源项目选型时，默认完成横向对比报告与场景矩阵，保存到 `src/content/docs/comparisons/<topic>.md`。
- 用户要求整理、新增或更新 Prompt 提示词时，按场景保存到 `src/content/docs/prompts/<topic>.md`，并将完整 Prompt 放进代码块中以便一键复制。
- 明确的“快速看一下”“仅在对话中回答”“不保存文件”等要求优先。

## 目录与文档格式

- `src/content/docs/research/`：开源项目单项目研究报告（如 `openai--codex.md`）
- `src/content/docs/comparisons/`：横向对比与选型报告
- `src/content/docs/prompts/`：Prompt 提示词库

每篇 Markdown 文档顶部**必须**包含 Starlight frontmatter（含 `tags` 与 `date`，供星图分类、悬停预览与近期高亮使用）：

```markdown
---
title: "报告标题"
description: "一句话核心结论或适用场景"
tags: ["主领域标签", "细分标签"]
date: "YYYY-MM-DD"
---
```

- 报告中支持使用 ```` ```mermaid ```` 代码块绘制架构图或流程图，页面会自动渲染为 SVG。
- 临时克隆的第三方源码请放到 `/tmp/`，不要提交到本仓库。

## 研究质量要求

- 报告按「定位与价值 → 功能与边界 → 架构与实现 → 选型与落地」四层结构组织；顶部优先给出 2～3 行核心结论，方便移动端快速阅读。
- 记录研究时的仓库 commit / 版本与研究日期；区分官方声明、源码核对、实际验证与分析推断。
- 关键能力回到直接实现及其调用路径核对，不仅凭 README 下结论。
- 遵循“以用定存、渐进式总结”原则：同一领域积累 3～5 篇单点研究后，主动提示用户沉淀横向对比报告并更新总览页的领域核心结论（完整维护方法论见 `src/content/docs/research/personal-knowledge-base-methodology.md`）。

## 发布与 Git 约定

- 本仓库直接在 `master` 分支维护与提交；推送到 `origin master` 后，GitHub Actions 会自动构建并发布到 `https://king5-12.github.io`。
