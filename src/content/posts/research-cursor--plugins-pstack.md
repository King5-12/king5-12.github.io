---
title: "pstack 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "pstack 是 Cursor 工程师 Lauren Tan（poteto）维护的开源 Cursor 插件（附带官方自动生成的 Claude Code 适配包），2026-12-01 核对到的最新版本是 0.15.50。用大白话说，它不是再造一个写代码的 AI，而是给编程 Agent 配了一套“团队"
tags: ["research"]
---

# pstack 研究报告

## 结论摘要

pstack 是 Cursor 工程师 Lauren Tan（poteto）维护的开源 Cursor 插件（附带官方自动生成的 Claude Code 适配包），2026-12-01 核对到的最新版本是 `0.15.50`。用大白话说，它不是再造一个写代码的 AI，而是给编程 Agent 配了一套“团队工作规范 + 分工剧本 + 本地硬校验工具”。好比你带几个外包程序员一起修线上 bug：如果只丢一句“帮我改一下”，对方可能不先复现就直接改代码、顺手加一堆没用的注释，或者把活转包给下级时把你的要求全弄丢；pstack 的做法就是把“先在真实入口复现、直接顺着代码查、派活时必须附带工作守则、改完删掉废话和套话、重要设计找不同模型互相挑刺”写成一套可复用的剧本与工具，让 AI 按老练工程师的习惯干活。 [官方源码][source] · [上游最新提交][latest-pstack]

它最值钱的设计有三块：一是用 `worker.md` 解决“子代理丢规则”的常见坑，要求每次派活首行先读守则并继续向下透传；二是在模型路由上按任务轻重分档，默认 Opus 5.5 优先且全员封顶 `xhigh`，跨供应商评审用不同厂商模型互相挑刺；三是自带纯 TypeScript 编写的确定性 CLI 工具 `/statechart`，把并发协议（TLA+）和数学证明（Lean 4）编译成业务可读的 Mermaid 图和退出码门禁，而不是让大模型靠猜去“肉眼审查”。在最新 `0.15.50` 版本中，项目刚完成一次大幅瘦身（删除冗长规则和重型 Orchestrate 编排层），新增了帮你把模糊想法翻译成专业术语的 `/reframe`，并为 `/statechart` 补上了完整的 Lean 4 证明编译与审计管线。 [主入口][poteto-mode] · [Worker 规则][worker-md] · [Lean 管线][lean-pipeline]

日常研发想提升 AI 交付质量、减少套话和“看起来能跑”的代码，可以直接借鉴它的剧本、原则和 `worker.md` 透传机制；如果团队需要审查复杂状态机或形式化证明，`/statechart` 也能独立拿来当本地验证工具。采用前提是接受它以 Cursor 为主宿主（Claude Code 适配包缺少 Cursor 专属自动化与原生跨供应商 Gemini 面板），且 `/statechart` 落地需要团队愿意维护 TLA+ 或 Lean `v4.34.1` 规范。本次已完成固定版本源码核对和 119 项离线单元测试，但未在真实 Cursor / Claude Code 会话中跑端到端实测，实际技能命中率、多模型耗时与 token 成本仍待在目标环境中验证。

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 面向编程 Agent 的开源工程工作流插件，通过技能文档、22 份任务剧本、24 条工程原则、子代理规则和独立验证 CLI，约束 AI 的调查、设计、实现、审查与交付 |
| 项目标识 | `cursor--plugins-pstack` |
| 上游仓库 / 官方文档 | [cursor/plugins · pstack][source] · [官方安装说明][upstream-readme] |
| 研究依据 | 2026-12-01 核对 `cursor/plugins` 的 `main`，仓库快照固定为 `43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9`（pstack 最新改动提交为 `eb55343ae3a4756eb49fee9367d1e870992414b4`），manifest 版本为 `0.15.50`。[Manifest][manifest] |
| 源码快照链接 | [pstack 固定快照][source] · [相对 0.15.42 差异][compare] |
| 研究日期与深度 | 2026-12-01，标准研究（含 `statechart` 本地离线单元测试实测） |
| 研究问题 | pstack 如何约束编程 Agent 与子代理协作、`0.15.50` 完成了哪些核心重构、`/statechart` 双引擎形式化审计如何工作、以及在不同宿主中的采用边界 |
| 范围 | 以 `pstack/` 插件源码、22 份剧本、模型路由、`/reframe`、`/statechart`（TLA+ 与 Lean 4）及 `harness/pstack` 官方 Claude Code 生成包为主；Cursor 专属自动化 `benny` 按源码辨认，未在生产环境触发 |
| 许可证依据 | MIT 许可。[LICENSE][license] |

### 近期演进（0.15.43–0.15.50）

相比上次对照基线 `0.15.42`（`bf0c7cd80abdbf7fe47b634978a7d1b4071f71a7`），区间内共 8 次针对 `pstack` 的上游提交（含 `harness/pstack` 官方 Claude Code 生成包同步），整体围绕“减重瘦身、规则透传、模型路由收口、前置术语澄清与 Lean 4 证明审计”五条线演进： [固定版本差异][compare]

| 版本与提交 | 关键演进与实际影响 |
| --- | --- |
| `0.15.43` · [2f87c85][c-43] | 全面瘦身与架构收口：删去 1,381 行冗长规则与多套重型子流程，移除 `Orchestrate` 剧本（复杂任务转交 `figure-it-out`）和 `check-plan.mjs`；`reflect` 改为单文件无子代理，`architect` 缩为短简报（争议设计转交 `arena`）；新增 `worker.md` 向子代理透传操作者规则；模型路由改为 Opus 5.5 优先、`xhigh` 封顶、Fable 5.2 降为显式例外，`setup-pstack` 升级为 `# defaults: 3` 并去掉 `unlimited` 预算。 |
| `0.15.44–0.15.45` · [e58dd04][c-44] · [dd24b67][c-45] | 评审与设计面板中的 Gemini 席位切换为 `gemini-4-neon-xhigh`，`setup-pstack` 为其配置独立预算映射（`large` 保持 `xhigh`，`medium` 降 `high`，`small` 降 `medium`），并同步更新迁移规则与 Claude Code 适配文档。 |
| `0.15.46` · [0b46ec3][c-46] | 修复 `/statechart` 原生 Windows 兼容性：行读取统一兼容 `\r?\n` 以解析 TLC 输出，进程组终止与清理不再依赖 `/bin/sh`，为 `java`/`mise` 启用 `windowsHide`。 |
| `0.15.47–0.15.48` · [2dd5c0c][c-47] · [9e278fe][c-48] | 新增并增强 `/reframe` 技能：当用户描述模糊或可能对应多个问题时，先列出 2–3 个候选问题及区分信号，再给出 8–12 个经核对的高杠杆专业术语和 2–3 个跨领域类比（标明失效处），最后用专业术语重写需求。 |
| `0.15.49–0.15.50` · [4d5593e][c-49] · [eb55343][c-50] | `/statechart` 新增 Lean 4 证明编译与审计模式（+14,631 行，含 `Extract.lean`、纯 TypeScript 编译 passes、Mermaid 渲染与 10 组语料测试），支持把 `.lean` 定理直接编译为依赖图、证明树与审计报告，并进一步收紧技能与渲染文档表述。 |

## 2. 主要问题与项目价值

| 用户 / 场景 | 具体问题 | 常见解决方式 | pstack 的解决方式 | 价值及边界 |
| --- | --- | --- | --- | --- |
| 日常修 Bug 与迭代开发 | 编程 Agent 不先复现就改代码、满屏套话和多余注释、缺少真实运行证据 | 每次在聊天框手工贴长篇提示词，或事后人工返工清理 | `/poteto-mode` 按任务匹配 22 份剧本并写入宿主 todolist，配合 24 条工程原则和 `/deslop`、`/no-comments` 把关交付 | 把经验沉淀为可复用流程；仍依赖宿主遵守规则，不能替代真实单测与 CI |
| 多子代理协作与并行拆活 | 斜杠技能规则只加载在主会话，派出去的子代理看不到操作者约束，容易乱弹提问或改偏方向 | 主 Agent 每次手写冗长提示词，或放弃派发子代理 | 强制派活首行写 `Read <path>/worker.md before anything else.`，透传操作者规则并要求下级继续向下传递 | 显著降低多级委派时的规则漂移；若子代理跳过首行指令或宿主不支援文件读取，约束会失效 |
| 需求模糊、外行描述不清 | 开发者只有模糊直觉，直接让 AI 写代码往往南辕北辙 | 多轮开放式闲聊，容易被模型顺着错误前提带偏 | `/reframe` 先识别 2–3 个候选问题与区分信号，再给出核对过链接的专业术语和跨领域类比，重写成可执行需求 | 在动手前对齐问题定义；术语核对质量受限于 Agent 当时的检索与核实能力 |
| 重要架构设计与代码审查 | 单模型自说自话，容易盲区共振，或给出纸上谈兵的空泛评审 | 人工多轮追问，或手工复制代码到多个网页版模型对比 | `arena` 在隔离 worktree 跑多模型候选并由跨供应商评委打分融合；`interrogate` 找 diff 漏洞且只保留运行可证的问题 | 引入跨厂商对抗视角，减少盲点；多模型并行会放大耗时与 token 消耗，且 Claude Code 无法直接复用 Gemini 评委 |
| 并发协议与关键不变量审查 | TLA+ 状态机和 Lean 4 证明晦涩难读，团队难以判断证明是否藏了 `sorry` 或自定义公理 | 仅靠少数专家肉眼阅读规范，或放弃形式化验证 | `/statechart` 用纯确定性 CLI 把 `.tla` / `.lean` 编译成业务可读 Mermaid 图、审计报告和退出码门禁（0/1/2） | 彻底绕开大模型“幻觉审查”，健全性底线由代码强约束；前提是团队愿意维护 TLA+ 或 Lean `v4.34.1` 代码 |

## 3. 核心能力与边界

| 能力 | 实现方式及前提 | 能力边界 | 证据类型 | 证据引用 |
| --- | --- | --- | --- | --- |
| 任务路由与工程原则 | 原生技能与剧本；`/poteto-mode` 匹配 22 份剧本并写入宿主 todolist，复杂或未覆盖任务交由 `figure-it-out`，24 条原则以内联索引按需加载 | 依赖主会话正确触发技能并按步骤执行；`0.15.43` 已移除重型 `Orchestrate` 编排层 | 源码核对 | [Poteto Mode][poteto-mode] · [Bug fix][bug-fix] · [Shipping][shipping] |
| 子代理规则透传（`worker.md`） | 提示词契约；要求每次派发 `Task` / `poteto-agent` 首行先读 `worker.md` 并向下级继续透传 | 属于约定型约束，非宿主内核强制拦截；覆盖操作者身份、验收门槛、禁止乱弹提问与 PR 格式 | 源码核对 | [Worker 规则][worker-md] · [触发器][poteto-triggers] |
| 角色化模型路由与预算 | 配置生成；`/setup-pstack` 探测可用模型后写入用户规则（Cursor 为 `~/.cursor/rules/pstack-models.mdc`，Claude Code 为 `~/.claude/rules/pstack-models.md`） | 默认 Opus 5.5 优先、`xhigh` 封顶；Fable 5.2 仅在用户点名或同一任务两次 Opus 5.5 xhigh 失败后启用；Claude Code 需显式传 `model` 与 `effort`，非 Claude 的 `gemini-*` 会回退为继承当前会话模型 | 源码核对 | [模型路由][poteto-subagents] · [Setup 规则][setup-pstack] · [Claude Code 适配][claude-adapter] |
| 前置澄清（`/reframe`） | 原生技能；结合用户代码与原始描述输出候选问题、8–12 个专业术语（须核对真实项目/论文链接）、跨领域类比与重写后的需求 | 面向需求探索与问题定界，不直接产出可运行代码 | 源码核对 | [Reframe][reframe] |
| 多模型并行与对抗协作 | 原生技能；`swarm` 做多切片并行汇总，`arena` 在隔离 worktree 跑多模型候选并由跨供应商评委打分融合，`interrogate` 只保留运行可证的 diff 漏洞，`architect` 仅输出短简报 | 跨供应商评审在 Cursor 中默认覆盖 Anthropic 与 Gemini（`claude-opus-5-5-high-fast` + `gemini-4-neon-xhigh`）；在单一模型受限环境中会退化为同家族模型 | 源码核对 | [Swarm][swarm] · [Arena][arena] · [Interrogate][interrogate] · [Architect][architect] |
| 双引擎形式化验证编译器（`/statechart`） | 独立 TypeScript CLI；按首参后缀分流 `.tla`（TLA+/TLC）与 `.lean`（Lean `v4.34.1`），核心 IR/passes/渲染与 `node:` 运行时零耦合 | 离线编译 passes、Windows `\r\n` 兼容与 `--view` 防隐藏健全性底线已实测通过；实跑 TLA+/Lean 需本机具备 Java/TLC 或 Lean `v4.34.1` 工具链 | 源码核对 + 实际验证 | [CLI 入口][statechart-cli] · [Lean 管线][lean-pipeline] · [Statechart 技能][statechart-skill] |
| 跨宿主适配与自动化 | `harness/pstack/` 由脚本自动同步生成 Claude Code 插件包；`automations/benny` 为 Cursor 专属休眠态 Slack 缺陷分诊与自动修复包 | Claude Code 不包含 Cursor Automations、Bugbot 与原生跨供应商 Gemini 面板 | 源码核对 | [官方生成包][harness] · [Claude Code 适配][claude-adapter] · [Benny][benny] |

## 4. 总体架构

[查看 pstack 0.15.50 总体架构图](assets/architecture.html)。图中展示用户目标经可选前置澄清进入 `poteto-mode` 路由后，如何联动规则透传、专项协作技能、子代理执行群与 `statechart` 确定性编译器，在 Cursor 或 Claude Code 宿主中输出验证证据与交付产物。

```mermaid
flowchart LR
    U[用户目标与代码库] --> P[poteto-mode 路由<br/>22 份剧本 · 24 条原则]
    U -.-> PRE[前置澄清<br/>reframe / sharpen]
    PRE -.-> P
    P --> R[模型与规则透传<br/>setup-pstack · worker.md]
    P --> S[专项协作技能<br/>why / swarm / arena / interrogate]
    P -.-> SC[statechart CLI<br/>TLA+/TLC · Lean 4 编译器]
    R --> T[子代理执行群<br/>poteto-agent · 跨模型评审]
    S --> T
    T -.-> H[宿主与适配层<br/>Cursor / Claude Code]
    H --> E[验证证据与交付<br/>复现、PR、.mmd 与报告]
    S --> E
    SC --> E
```

| 组件 / 层 | 职责 | 接口与依赖 | 关键源码位置 |
| --- | --- | --- | --- |
| 入口与路由层 | 声明插件清单供宿主发现技能与子代理；`poteto-mode` 按任务匹配 22 份剧本并写入宿主 todolist，未覆盖或复杂任务转交 `figure-it-out`；24 条原则以内联索引按需加载 | 依赖宿主斜杠命令、todolist 与文件读取能力；前置可衔接 `/reframe`、`/sharpen` | [Manifest][manifest] · [路由与剧本][poteto-mode] · [Reframe][reframe] |
| 委派与规则透传层 | `setup-pstack` 探测可用模型并将按角色分配的模型与预算写入用户级规则；`worker.md` 统一向所有下级 Agent 透传操作者规则、验收门槛与 PR 格式 | 写入 Cursor `~/.cursor/rules/pstack-models.mdc` 或 Claude Code `~/.claude/rules/pstack-models.md` | [Setup 规则][setup-pstack] · [Worker 规则][worker-md] · [模型路由][poteto-subagents] |
| 专项协作与对抗层 | `why` 追溯 commit/PR 历史背景；`architect` 输出轻量简报；`swarm` 多切片并行汇总；`arena` 隔离 worktree 跑多模型候选并跨供应商评审融合；`interrogate` 找 diff 漏洞且只留运行可证问题；`reflect` 单文件沉淀复盘 | 依赖宿主子代理调度、Git worktree 与多模型端点（默认三席面板：`claude-fable-5-2-high`、`claude-opus-5-5-high-fast`、`gemini-4-neon-xhigh`） | [Why][why] · [Architect][architect] · [Swarm][swarm] · [Arena][arena] · [Interrogate][interrogate] · [Reflect][reflect] |
| 确定性验证与自动化层 | `statechart` 独立 TypeScript CLI 覆盖 TLA+ 状态图与 Lean 4 证明审计双引擎，核心 IR/passes 与 `node:` 运行时完全隔离；另含 PR 监听与休眠态 Cursor 专属 `benny` 自动化包 | `statechart` 离线测试仅需 Node；在线分析依赖 Java/TLC 或 Lean `v4.34.1`；`benny` 依赖 Cursor Automations 与 Slack | [Statechart CLI][statechart-cli] · [Lean 管线][lean-pipeline] · [Toolchain][lean-toolchain] · [Benny][benny] |
| 跨宿主适配层 | 仓库根目录 `harness/pstack/` 随上游同步生成 Claude Code 插件包，映射工具名、子代理字段与模型 slug | Claude Code 调用 `pstack:poteto-agent` 须显式传 `model` 与 `effort`（去掉 `-fast`），非 Claude 模型回退继承会话模型 | [Claude Code 适配][claude-adapter] · [官方生成包][harness] |

部署与状态归属：pstack 本身不包含常驻服务端进程或独立数据库，整体以纯文件插件形态寄宿在 Cursor 或 Claude Code 中。持久化状态仅分布在三处：一是用户级模型与预算规则文件（`pstack-models.mdc` / `pstack-models.md`）；二是宿主会话内的 todolist 与子代理上下文；三是用户代码仓库中的代码改动、worktree 以及 `statechart` 输出到 `--out` 目录的 `.mmd` / `report.md` 产物。

## 5. 核心流程与关键概念

[查看核心执行路径与形式化审计管线图](assets/core-flow.html)。图中并列展示日常开发的 `/poteto-mode` 剧本路由 + `worker.md` 委派闭环，以及 `/statechart` 的 TLA+/Lean 4 确定性审计管线。

```mermaid
flowchart TD
    subgraph A[路径一：日常缺陷修复与子代理委派]
        A1[匹配 bug-fix 剧本写入 todolist 并在真实入口复现] --> A2[首行注入 worker.md · 按角色选档 Opus 5.5 xhigh]
        A2 --> A3[poteto-agent 查代码 / why 查历史 / 跨边界走 architect 或 arena]
        A3 --> A4[原用户入口复验 · /deslop 与 /no-comments · ready 提交 PR]
    end
    subgraph B[路径二：Lean 4 证明可视化审计]
        B1[statechart CLI 按 .lean 后缀分流并校验 Lean v4.34.1] --> B2[Extract.lean 单次 elaboration 导出 facts.json]
        B2 --> B3[纯 TS 管线：公理/信任分析 + 视图健全性底线拦截]
        B3 --> B4[输出 lemmas.mmd / proof.mmd / report.md 与退出码 0/1/2]
    end
```

### 路径一：日常缺陷修复与子代理委派

1. 入口与复现：用户在主会话输入 `/poteto-mode <目标>`，主会话匹配 `bug-fix` 剧本并把步骤写入宿主 todolist，首先要求在真实用户入口复现问题，不凭猜测直接改代码。[Poteto Mode][poteto-mode] · [Bug fix][bug-fix]
2. 追踪与委派：执行者直接顺着代码排查，必要时用 `/why` 查 commit 和 PR 历史背景；需要派发 `poteto-agent` 子代理时，强制在首行写入 `Read <path>/worker.md before anything else.`，并按 `pstack-models.mdc` 传入角色模型（代码委派、判断和写作默认 `claude-opus-5-5-xhigh-fast`，机械修改、Swarm 和验证用 `claude-opus-5-5-high-fast`）。若同一任务两次 Opus 5.5 xhigh 失败或用户明确点名，才升级至 Fable 5.2。[Worker 规则][worker-md] · [模型路由][poteto-subagents] · [Why][why]
3. 评审与交付：跨函数边界的改动先过轻量 `/architect`（有争议或大型设计转交 `/arena` 做多模型对抗与手工融合）；改完后回到原用户入口复验，提交前走 `/deslop`、`/no-comments` 清理废话与冗余注释，再按 `opening-a-pr` / `shipping` 直接以 ready 状态交付 PR。[Architect][architect] · [Arena][arena] · [Shipping][shipping]

### 路径二：Lean 4 证明可视化审计（`0.15.49` 新增）

1. 分流与校验：用户或 Agent 执行 `scripts/statechart FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]`，CLI 根据首个位置参数的 `.lean` 后缀进入 Lean 模式（`.tla` 则进入 TLA+/TLC 模式），校验参数、`--out` 目录安全性与 Lean `v4.34.1` 工具链。[CLI 入口][statechart-cli] · [Toolchain][lean-toolchain]
2. 事实导出与纯 TS 编译：`Extract.lean` 对目标文件做一次 elaboration，导出 `format: 1` 的 `facts.json`；随后 `compileLean()` 依次执行 `contract`、`checkAxioms`、`analyzeTrust`、`applyLemmaView`、`reduceLemmas`、`budgetLemmas` 生成依赖图 `lemmas.mmd`，并对 tactic 脚本执行 `attribute`、`checkTree`、`buildBlocks`、`analyzeProofMarks`、`inlineBlocks`、`foldSiblings`、`budgetBlocks` 生成证明树 `proof.mmd` 与 `report.md`。[Lean 管线][lean-pipeline]
3. 健全性底线与退出码门禁：编译管线强制三条底线——自定义视图绝不能隐藏目标定理、`sorry`、报错步骤、原生计算或自定义公理，也不能把未证明分支改绿。CLI 退出码直接充当 CI/审计门禁：`0` 表示闭合证明且仅用标准公理；`1` 表示存在 `sorry`、报错步骤、未闭合目标、`native_decide` 或自定义公理；`2` 表示参数错误、视图越权或版本不匹配等工具错误。[退出码约定][statechart-skill]

| 核心概念 / 抽象 | 含义 | 在流程中的作用 | 源码 / 资料依据 |
| --- | --- | --- | --- |
| `poteto-mode` 与 22 份剧本 | 任务路由入口与按场景拆分的标准操作步骤 | 将笼统目标转为宿主 todolist 的具体步骤，复杂未覆盖任务兜底到 `figure-it-out` | [Poteto Mode][poteto-mode] |
| `worker.md` | 独立于主会话的操作者约束文件 | 解决子代理读不到斜杠技能的问题，并要求下级继续向下级透传 | [Worker 规则][worker-md] |
| `pstack-models` 规则 | 由 `/setup-pstack` 生成的用户级角色模型映射 | 把高推理档位（Opus 5.5 xhigh）与高吞吐档位（Opus 5.5 high）、跨供应商评审面板固化到本地配置 | [Setup 规则][setup-pstack] |
| `/reframe` | 前置问题重述与专业术语映射技能 | 在写代码前消歧模糊需求，用核对过的专业词汇与跨领域类比校准方向 | [Reframe][reframe] |
| `statechart` 双引擎 IR | 与 `node:` 隔离的纯 TypeScript 编译器核心 | 将 TLA+/TLC 与 Lean 4 输出统一转为 Mermaid 图、可读报告与确定性退出码 | [Statechart CLI][statechart-cli] · [Lean 管线][lean-pipeline] |

## 6. 关键设计与取舍

| 设计 | 实现及证据 | 带来的收益 | 代价 / 限制 | 成立条件 |
| --- | --- | --- | --- | --- |
| 大幅瘦身规则、删除重型编排层 | `0.15.43` 删去 1,381 行冗长规则，移除 `Orchestrate`、`check-plan.mjs`，将 `reflect` 改为单文件、`architect` 缩为短简报。[2f87c85][c-43] · [Reflect][reflect] | 释放模型上下文给真实代码和运行证据，减少无意义的子代理嵌套和套话 | 失去了多阶段自动编排模板，大型任务更依赖主模型自身的判断力与 `figure-it-out` | 使用较强推理模型（如 Opus 5.5 xhigh）作为主执行者 |
| `worker.md` 首行指令透传 | 派活时首行强制注入 `Read <path>/worker.md before anything else.` 并要求逐级向下传递。[Worker 规则][worker-md] · [触发器][poteto-triggers] | 零宿主改动即可在多级子代理间保持一致的验收标准、提问纪律和 PR 规范 | 依赖子代理自觉遵循首行指令，缺少运行期硬拦截；多一次文件读取开销 | 子代理具备读文件能力且遵循系统提示优先级 |
| Opus 5.5 优先、`xhigh` 封顶与跨供应商评委 | 主委派默认 Opus 5.5 xhigh，取消 `unlimited` 预算，Arena 评委池去掉同属 Anthropic 的 Fable，只保留 Opus 5.5 与 `gemini-4-neon-xhigh`。[模型路由][poteto-subagents] · [Arena][arena] | 控制算力失控风险，同时在设计对抗中保持真正跨厂商的多样性 | Claude Code 无法直接调用 Gemini 评委（回退继承当前会话模型），跨厂商优势在非 Cursor 宿主缩水 | 团队同时具备 Anthropic 与 Google 模型访问权限（如 Cursor 订阅） |
| 形式化审计交给确定性纯 TS 管线 | `/statechart` 用 `Extract.lean` / TLC 导出事实，纯 TS passes 做规约、裁剪与健全性拦截，退出码 0/1/2 作为门禁。[Lean 管线][lean-pipeline] · [Statechart 技能][statechart-skill] | 彻底避免大模型编造证明结论或漏看 `sorry`；核心 passes 零 `node:` 依赖，易测且跨平台（含 Windows） | 需要额外维护 TLA+ 或 Lean `v4.34.1` 规范代码与对应工具链 | 关键并发协议、状态机或高可靠不变量需要强审计证据 |

## 7. 适用与不适用场景

| 场景 / 需求 | 适配判断 | 理由与证据 | 前提 / 需补齐的能力 |
| --- | --- | --- | --- |
| 日常研发提质、减少 AI“套话和烂代码” | 适合 | `poteto-mode` 的“先复现、直接追代码、拿运行证据说话”、24 条工程原则与 `worker.md` 透传机制开箱即用，且已被大幅瘦身。[Poteto Mode][poteto-mode] · [Worker 规则][worker-md] | 团队需配合真实可运行的测试或复现入口 |
| 需求模糊、跨领域技术方案探索 | 适合 | 可单独复用 `/reframe`、`/sharpen` 与 `/arena`，先定清问题边界与专业术语，再做多方案对比与手工融合。[Reframe][reframe] · [Arena][arena] | `/reframe` 需具备联网或资料检索能力以核对术语出处 |
| 并发协议、状态机或关键不变量的形式化审查 | 有条件适合 | `/statechart` 同时支持 TLA+ 和 Lean 4，能把晦涩规范转成业务可读 Mermaid 图与最短反例/未证明路径，且有健全性硬门禁。[Statechart 技能][statechart-skill] | 团队愿意维护 TLA+ 模型或 Lean `v4.34.1` 证明代码，并配置本地 Java/TLC 或 Lean 工具链 |
| 非 Cursor 宿主或单一模型受限环境 | 有条件适合 | Claude Code 虽有官方自动生成包 `harness/pstack`，但缺少 Cursor Automations、Bugbot 与原生跨供应商 Gemini 面板，且模型 slug 会降级为 `model` + `effort`（去掉 `-fast`）。[Claude Code 适配][claude-adapter] | 按目标宿主裁剪模型路由和自动化部分，不能指望完整复现 Cursor 跨厂商评审 |
| 需要硬性运行时权限隔离或企业级审批流 | 不适合 | pstack 本质是提示词、剧本与本地验证脚本集合，不提供服务端 RBAC、多租户隔离或运行期工具拦截引擎 | 需由宿主平台或业务后端另行提供权限、审计与审批控制 |

## 8. 优点、局限与成熟度

| 优点 / 局限 | 具体事实及证据 | 适用条件 | 对采用的影响 |
| --- | --- | --- | --- |
| 优点：克制而务实的工程品味 | `0.15.43` 主动删去 1,381 行冗余提示和重型编排层，把“先复现、直接追代码、拿证据说话”落到最小必要文本。[2f87c85][c-43] | 希望提升 Agent 真实交付质量而非堆砌复杂框架的团队 | 可直接拆解复用单条原则、剧本或 `worker.md`，无需全盘照搬 |
| 优点：确定性与推理职责分明 | 语义澄清与编码交给大模型，状态机与定理证明的健全性审计完全交给零 `node:` 依赖的纯 TypeScript 编译器和退出码门禁。[Lean 管线][lean-pipeline] | 对并发正确性或关键不变量有审计要求的模块 | 提供了“AI 辅助 + 确定性校验”的清晰工程范本 |
| 局限：深度绑定 Cursor 生态与多模型档位 | 模型 slug（如 `claude-opus-5-5-xhigh-fast`、`gemini-4-neon-xhigh`）与 `benny` 自动化面向 Cursor 设计，Claude Code 存在功能与模型降级。[Claude Code 适配][claude-adapter] · [Benny][benny] | 非 Cursor 用户或单模型受限环境 | 迁移到其他宿主时需重写模型映射并放弃部分跨厂商评审能力 |
| 局限：端到端效果与成本尚无公开基准 | 仓库未附带大规模真实任务命中率、多模型路由耗时与 token 消耗对比数据；本次亦未在真实宿主中执行端到端会话实测 | 关注 ROI 与 token 预算的团队 | 引入前建议在团队内部真实仓库做小范围对照试用 |

维护与迁移成本：项目托管在 `cursor/plugins` 主仓库下，由 Cursor 工程师持续迭代（2026 年末保持高频版本演进，`0.15.43` 到 `0.15.50` 连续 8 次针对性提交），MIT 许可降低二次改造门槛。由于大部分资产是可读的 Markdown 剧本和独立 TypeScript CLI，局部借鉴成本极低；但全量跟进上游时需注意模型路由档位与规则格式（如 `setup-pstack` 的 `# defaults: 3`）可能随新模型发布而变化。

## 9. 上手路径与验证情况

### 最小上手路径

以下安装与初始化步骤来自官方说明，本次未在 Cursor 或 Claude Code 宿主内实际安装插件或调用子代理： [官方 README][upstream-readme]

- Cursor：在对话中运行 `/add-plugin pstack`，先执行 `/setup-pstack` 探测可用模型并生成 `~/.cursor/rules/pstack-models.mdc`，日常开发通过 `/poteto-mode <目标>` 启动。
- Claude Code：通过 `/plugin marketplace add cursor/plugins` 与 `/plugin install pstack@cursor-plugins` 安装官方生成包 `harness/pstack`，命令前缀为 `/pstack:`，模型规则写入 `~/.claude/rules/pstack-models.md`。
- 独立使用 `/statechart`：在 `pstack/skills/statechart/scripts` 下可直接通过 `scripts/statechart FILE.tla|FILE.lean ...` 运行（离线单测仅需 Node；实际模型/证明检验需本机 Java/TLC 或 Lean `v4.34.1`）。

### 验证记录

| 问题 / 假设 | 方法与环境 | 输入 / 配置 | 实际结果 | 支持的结论与限制 | 产物 / 证据 |
| --- | --- | --- | --- | --- | --- |
| `0.15.43–0.15.50` 演进、规则透传与跨宿主适配是否与声明一致 | 检出上游固定快照 `43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9`，逐一核对全部 8 个提交、主入口、`worker.md`、`setup-pstack`、`/reframe`、`/statechart` 与 `claude-code.md` | 固定快照静态源码走读 | 全部事实、版本号（`0.15.50`）、模型路由规则、Lean 管线 passes 与 Claude Code 降级边界均已核实 | 确认源码结构与机制设计；不能直接证明真实会话中的模型遵从率 | [固定版本差异][compare] · [Manifest][manifest] |
| `/statechart` TLA+ 与 Lean 4 离线编译管线、Windows 兼容与健全性底线是否可用 | 2026-12-01 在 Node `v22.20.0` 下，于 `pstack/skills/statechart/scripts` 运行 7 组无外部依赖单元测试（`chart`、`messages`、`pipeline`、`lean-cli`、`lean-deps`、`lean-steps`、`lean-view`） | 纯离线 Node 测试，不涉及大模型调用与 token 消耗 | **119/119 全部通过**，实测进程耗时 **3.842 秒**（源码拉取不计入） | 验证了 TLA+ 绘图、Windows `\r\n` 行尾解析、纯模块零 `node:` 依赖、10 组 Lean 语料回放、信号清理及 `--view` 防隐藏拦截 | [CLI 入口][statechart-cli] · [Lean 管线][lean-pipeline] |
| 属性测试、真实工具链（Java/TLC、Lean `v4.34.1`）与宿主端到端效果 | 未执行 | 未安装 `devDependencies`（`fast-check`），未运行 `lean-attribute.test.ts`、`lean-render.test.ts`、`lean-live.test.ts` 或 Pele 渲染器，未跑 Cursor/Claude Code 会话 | 未执行 | 真实技能命中率、多模型路由耗时、token 成本及真实 Lean/TLC 二进制联调结果待在目标环境实测 | — |

## 10. 研究结论与可借鉴点

- 本次建议：日常使用 Cursor 或 Claude Code 的研发团队建议直接试用或拆解借鉴；如果团队关注并发协议与关键不变量审计，可重点评估独立 CLI 工具 `/statechart`。
- 采用条件：完整体验多模型对抗评审需要 Cursor 环境与跨厂商模型权限（Anthropic + Gemini）；在 Claude Code 或单一模型环境中，应先按目标宿主裁剪 `setup-pstack` 映射与评审面板。
- 可借鉴设计：
  - `worker.md` 逐级透传模式：任何支持子代理的 Agent 系统，都可以用极低成本把操作者约束沉淀为单文件并在派活首行强制加载，解决多级委派丢规则问题。
  - 定期给提示词“减重”：pstack 在 `0.15.43` 主动删掉 1,381 行冗长规则和重型 Orchestrate，说明当底层模型变强时，把上下文还给真实代码和运行证据比堆叠流程模板更有效。
  - 确定性编译器兜底高风险审查：`/statechart` 把“不能隐藏 `sorry`/自定义公理/报错步骤”写成纯 TypeScript 硬规则和退出码门禁，值得所有 AI 辅助审计工具复用。
- 关键未决问题：在真实中型业务仓库中，开启 `/poteto-mode` 与多模型 `arena` / `interrogate` 后的缺陷拦截收益、端到端耗时及 token 成本增量尚未实测，需要在同一批真实任务上做前后对照。
- 反例与推荐边界：若团队需要的是确定性权限拦截、服务端审批流或跨租户隔离，pstack 这类宿主侧提示词插件无法替代平台级治理，不应作为安全边界使用。

## 参考资料与相关产物

- 报告配图：[pstack 0.15.50 总体架构图](assets/architecture.html) · [核心执行路径与形式化审计管线图](assets/core-flow.html)
- 仓库导航：[研究总索引](../INDEX.md) · [项目源码清单](../../projects/registry.json)
- 上游与固定版本源码永久链接：
  - [pstack 官方源码目录（43fc4fd）][source] · [最新 pstack 提交（eb55343）][latest-pstack] · [0.15.42..0.15.50 差异][compare]
  - [Manifest][manifest] · [LICENSE][license] · [官方安装说明][upstream-readme]
  - 版本提交记录：[0.15.43 (2f87c85)][c-43] · [0.15.44 (e58dd04)][c-44] · [0.15.45 (dd24b67)][c-45] · [0.15.46 (0b46ec3)][c-46] · [0.15.47 (2dd5c0c)][c-47] · [0.15.48 (9e278fe)][c-48] · [0.15.49 (4d5593e)][c-49] · [0.15.50 (eb55343)][c-50]
  - 核心技能与规则：[Poteto Mode][poteto-mode] · [触发器][poteto-triggers] · [模型路由][poteto-subagents] · [Worker 规则][worker-md] · [Setup 规则][setup-pstack] · [Reframe][reframe] · [Reflect][reflect] · [Architect][architect] · [Arena][arena] · [Swarm][swarm] · [Interrogate][interrogate] · [Why][why] · [Bug fix][bug-fix] · [Shipping][shipping]
  - 形式化审计与跨宿主适配：[Statechart 技能][statechart-skill] · [Statechart CLI][statechart-cli] · [Lean 管线][lean-pipeline] · [Lean Toolchain][lean-toolchain] · [Claude Code 适配][claude-adapter] · [官方生成包][harness] · [Benny 自动化][benny]

[latest-pstack]: https://github.com/cursor/plugins/commit/eb55343ae3a4756eb49fee9367d1e870992414b4
[source]: https://github.com/cursor/plugins/tree/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack
[manifest]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/.cursor-plugin/plugin.json
[license]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/LICENSE
[compare]: https://github.com/cursor/plugins/compare/bf0c7cd80abdbf7fe47b634978a7d1b4071f71a7...43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9
[upstream-readme]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/README.md#install
[c-43]: https://github.com/cursor/plugins/commit/2f87c854fe3e2fcda44ca86b46ede35aad3c46b7
[c-44]: https://github.com/cursor/plugins/commit/e58dd043600587dbaf58ba315e7f2b38373eeb43
[c-45]: https://github.com/cursor/plugins/commit/dd24b6707267cd89c6621c4efc6fa91a1d0666ec
[c-46]: https://github.com/cursor/plugins/commit/0b46ec399d55f2829e88822998f53b84944837d3
[c-47]: https://github.com/cursor/plugins/commit/2dd5c0ccc5b207dc23a69759871a35954082cbf7
[c-48]: https://github.com/cursor/plugins/commit/9e278fe4d4ecd8bfe98b1b79bf4be662efb338cc
[c-49]: https://github.com/cursor/plugins/commit/4d5593ed7f5d978ab643800443aad3d8c131d289
[c-50]: https://github.com/cursor/plugins/commit/eb55343ae3a4756eb49fee9367d1e870992414b4
[poteto-mode]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/SKILL.md
[poteto-triggers]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/SKILL.md#L19-L29
[poteto-subagents]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/SKILL.md#L84-L100
[worker-md]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/worker.md
[setup-pstack]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/setup-pstack/SKILL.md
[reframe]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/reframe/SKILL.md
[reflect]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/reflect/SKILL.md
[architect]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/architect/SKILL.md
[arena]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/arena/SKILL.md
[swarm]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/swarm/SKILL.md
[interrogate]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/interrogate/SKILL.md
[why]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/why/SKILL.md
[bug-fix]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/playbooks/bug-fix.md
[shipping]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/poteto-mode/playbooks/shipping.md
[benny]: https://github.com/cursor/plugins/tree/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/automations/benny
[claude-adapter]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/docs/harness/claude-code.md
[harness]: https://github.com/cursor/plugins/tree/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/harness/pstack
[statechart-skill]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/statechart/SKILL.md
[statechart-cli]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/statechart/scripts/statechart.ts
[lean-pipeline]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/statechart/scripts/lean/pipeline.ts
[lean-toolchain]: https://github.com/cursor/plugins/blob/43fc4fd50d73f4f32cca95cf8563a4c7b24b80c9/pstack/skills/statechart/scripts/lean/toolchain.ts
