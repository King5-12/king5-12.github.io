---
title: "RRSI 深入研究：如何让 Harness 改进留下可迁移的收益"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "RRSI 是 Google Research 开源的 Agent 外围框架自动优化工具。它不重新训练大模型，而是像一位不断整理工作手册的工程师：先看 Agent 过去做题时哪些地方总出错、哪些习惯做得好，再自动改写提示词、工具或调用流程（即 Harness 代码），接着用真实任务考试验收，只有既考得"
tags: ["research"]
---

# RRSI 深入研究：如何让 Harness 改进留下可迁移的收益

## 结论摘要

RRSI 是 Google Research 开源的 Agent 外围框架自动优化工具。它不重新训练大模型，而是像一位不断整理工作手册的工程师：先看 Agent 过去做题时哪些地方总出错、哪些习惯做得好，再自动改写提示词、工具或调用流程（即 Harness 代码），接着用真实任务考试验收，只有既考得好、又没乱花 token 的新版本才会被留下来。

它最值得借鉴的不是某种新算法，而是把整套工程门禁串成了闭环：每次修改控制改动量、记下走过的弯路防止反复踩坑、先查有没有偷偷针对考题“背答案”（泄漏检查），最后还要拿到没见过的留出题（held-out）上验明正身。需要明确的是，这套“正则化”是搜索过程中的工程约束，而不是调整模型权重的梯度优化；分析器、提案器和选择规则本身也基本固定。

总体建议借鉴其思路并做受控验证，不宜直接接入业务生产。源码在成本统计缺失时的默认处理、修改归因、中断恢复一致性和模型后端适配上仍有明显边界。本次完成了核心与领域执行链路核对、8 项上游核心测试和 11 组离线行为探针，未复现论文性能。

## 1. 定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 类型 / 用户 | 自动改进 Agent 外围执行结构的研究框架；面向 Agent 研究及平台工程团队 |
| 上游 | [google-research/rrsi](https://github.com/google-research/rrsi) |
| 项目标识 | `google-research--rrsi` |
| 源码快照 | [`be50316e1db05914068a973f322770ef08ed7ba1`](https://github.com/google-research/rrsi/tree/be50316e1db05914068a973f322770ef08ed7ba1)，提交日期 2026-09-23 |
| 文档 / 论文 | 同 commit README；[arXiv 2609.24972v3](https://arxiv.org/html/2609.24972v3)，2026-10-04；二者不声明为同一次实验产物 |
| 日期 / 深度 | 2026-10-17；标准源码研究，补充核心行为验证 |
| 研究范围 | 搜索核心、三个 Domain 适配器、coding 的 Harbor 执行链、harness 结构原语；未审计全部第三方执行器 |
| 许可证 | [Apache-2.0](https://github.com/google-research/rrsi/blob/be50316e1db05914068a973f322770ef08ed7ba1/LICENSE)；第三方目录有独立声明 |

[完整源码导航](evidence.md) · [验证方法与限制](validation.md) · [架构图](assets/architecture.html) · [核心流程图](assets/core-flow.html)

## 2. 问题与价值

自动改提示、工具或流程很容易出现三个问题：只记住用于优化的任务；偶然高分版本被当成改进；不断堆叠复杂机制和额外调用来换分。RRSI 把“候选如何产生”和“谁能成为下一版”同时纳入约束。

| 问题 | 实现方式 | 价值与代价 |
| --- | --- | --- |
| 不知道改什么 | 从失败、能力缺口和成功习惯三个角度分析轨迹 | 能提出具体机制；依赖分析模型与轨迹质量 |
| 一次改太多，难以解释收益 | 编辑预算退火，记录修改标签与假设 | 候选变得较简单；独立修改数量仍依赖模型声明及评审 |
| 重复走失败路径 | JSONL 历史进入下一轮提示，停滞时探索未试组件 | 保存负面证据；提案器默认只接收近期窗口 |
| 分数与成本失控 | 分数底线、成本规则和领域守卫 | 不只看最高分；规则依赖完整测量和参数尺度 |
| 是否只是适应评测集 | 独立 held-out / OOD 运行入口 | 能测量迁移；不能因此保证任意新任务有效 |

## 3. 能力与边界

| 能力 | 实现与前提 | 证据 / 边界 |
| --- | --- | --- |
| 代码级 Harness 优化 | 原生；目标目录由 Domain.harness_path 定义 | 源码核对；搜索核心与权重不在默认修改范围 |
| 候选隔离与版本继承 | 原生 Git worktree / 分支 / commit | 源码核对；隔离候选文件，不等于隔离所有执行风险 |
| 泄漏筛查 | 正则规则 + LLM critic，有限次修复 | 源码及探针；启发式，不能证明没有泄漏 |
| 失败试次计零 | 由 Domain.score 补齐，aggregate 汇总 | coding 适配器核对；aggregate 自身不强制补齐 |
| 成本与退化控制 | 原生选择函数 | 实际探针；缺少 token 统计时相对成本变化按零处理 |
| 三类任务 | coding、workspace、engineering 的 Domain 原生实例 | 需要外部基准、执行环境、数据和判分器 |
| 新领域 | 二次开发 Domain 及领域提示 / 判分器 | 并非只填一个任务列表即可接入 |
| 模型替换 | policy 执行侧有 Harbor / LiteLLM 等适配 | 搜索侧直接使用 AnthropicVertex，不能笼统称为任意模型字符串即兼容 |
| 自主改进搜索器 / 训练权重 | 当前目标目录外 | 本次未找到实现；不应将系统层优化写成模型训练或元搜索器持续进化 |

证据：`domain.py`、`propose.py`、`critic.py`、`evaluate.py`、`selection.py`、`llm.py`，见[固定源码链接](evidence.md)。

## 4. 架构与状态

```mermaid
flowchart LR
    H[当前 Harness 与已有轨迹] --> A[Analyst / Digester]
    A --> P[Proposer 修改候选目录]
    P --> G[Critic / Smoke]
    G --> E[Domain 执行与判分]
    E --> S[Selector 分数及成本规则]
    S --> V[Commit / Frontier / History]
    V --> H
```

[可单独打开的架构图](assets/architecture.html)：六个组件；将 critic 与 smoke 合并成一个门禁节点，领域执行与判分合并展示；模型和评价器固定的边界在图注说明。异常分支见下面的流程和验证记录。

| 层 | 职责 | 主要实现 |
| --- | --- | --- |
| CLI / Driver | 装配配置、建基线、循环轮次、停止和重试控制 | `rrsi.py`、`driver.py` |
| Domain | 任务划分、实际执行、评分、轨迹转译、领域守卫 | `domain.py`、`domains/*/adapter.py` |
| 分析 / 提案 | 分派轨迹摘要，生成修改假设，读写候选代码 | `analyst.py`、`digester.py`、`propose.py` |
| 候选门禁 | diff 检查、标签复核、存活验证 | `critic.py`、`components.py`、`Run._draft` |
| 测量 / 选择 | 汇总 S/C、检查底线和成本、选合格候选 | `evaluate.py`、`selection.py` |
| 持久状态 | commit、轮次、假设、原始结果及当前版 | `gitops.py`、`history.py`、`loop.py` |

每领域 `runs/<domain>/frontier.json` 保存 incumbent、历史最佳分数 S* 和轮次轨迹；`history.jsonl` 保存逐修改事件；`r<t>/<variant>/` 保存提案、diff、critic 和候选评测；`jobs/` 保存领域原始结果。下一轮依赖当前 commit 及这些文件，单独复制一份提示不能恢复完整实验。

搜索状态与任务内状态必须区分：`mechanisms.py` 中的 Memory、ToolRegistry、subcall 是供目标 harness 接线的原语。存在这些类不表示当前 Agent 已经使用所有机制；它们何时激活取决于实际候选修改。

## 5. 一轮改进到底如何执行

[查看一轮改进执行图](assets/core-flow.html)。图中展示单轮从抽样轨迹、隔离改代码、泄漏与存活门禁到领域评测与版本更新的完整路径，以及门禁未通过时的提前淘汰分支。

```mermaid
flowchart TD
    A["校验版本并抽样高/低分轨迹"] --> B["分析轨迹并计算编辑预算"]
    B --> C["独立 Worktree 修改候选代码"]
    C --> D["Critic 泄漏检查与 Smoke 测试"]
    D -.->|未通过| R["提前淘汰并记录原因"]
    D --> E["Domain 隔离执行与判分"]
    E --> F["规则筛选：升级分支或保留原版"]
```

1. `rrsi.py main` 加载 Domain / RRSIConfig，`run` 交给 driver；没有 frontier 时先做 baseline。
2. `Run.round(t)` 校验分支 harness tree 与 frontier 一致，读取 incumbent 评测；抽取低分任务的较差轨迹和高分任务的较好轨迹。
3. Analyst 调用 Digester，将轨迹整理为失败模式、能力缺口、成功习惯。成功样本用来约束修改不要破坏已有能力。
4. 根据轮次计算预算，读取历史、停滞标志、未尝试组件及建议删除组件。
5. 每个候选从 incumbent 独立建 worktree。Proposer 以 JSON 动作读轨迹、读文件、精确替换或新建文件；`done` 声明修改标签、假设及预期影响。
6. Critic 检查 diff，必要时让提案器修复；标签用 diff 信号复核，然后执行 smoke。失败候选记录原因并停止评测。
7. Domain 执行候选并回收评分。以 coding 为例：`CodingDomain._harbor → scripts/run_eval.sh → Harbor → 候选 third_party/harbor_terminus2`。PYTHONPATH 指向候选 worktree，保证测的是修改后的代码。
8. `select_round` 判断 admissibility，在合格候选中选择最高 S；没有合格候选则保留原版。胜出时 fast-forward 分支，更新 frontier / history，再进入下一轮。

与任务内 Agent 循环的区别：外层按“完整版本”评估，内层才是模型调用工具、完成单个任务。模型在单次任务里自我反思，不自动触发一次 RRSI 版本升级。

### 选择规则的实际含义

令当前分数为 Sₜ、历史最高为 S*、候选为 S′，相对 token 成本变化为 ΔC。

- 首先要求 `S′ ≥ S* − δ`，避免通过一连串小退化持续下滑；这不是要求每轮都高于当前版。
- 当 `ΔS > δ`，要求 `ΔC ≤ β₀ + β₁ΔS`。分数增加必须足以解释新增推理成本。
- 在噪声带内，使用 `wₛΔS − w꜀ΔC + wₙν > 0`；ν 仅奖励此前未有胜出修改的结构组件。
- 领域守卫不能用高分抵消。例如 engineering 控制有效设计比例下降与无提交比例上升。

coding 默认 `δ=0.017、β₀=0.10、β₁=44.5、wₛ=0`。S 的单位是 0–1 的比例。`+1pp` 不应误代成 `+1`。这套参数下，噪声带内的更便宜版本可以被接受，即使分数略降；本次实测构造的 0.80→0.79、成本100→50通过，而0.80→0.77被历史底线拒绝。

## 6. 关键设计与实现取舍

| 设计 | 收益 | 实际限制 |
| --- | --- | --- |
| L0 风格编辑预算 | 减少一候选中混杂的修改 | 限的是 `done.edits` 声明数量，不是代码行数或可证明的独立机制数；默认20轮预算为4→2，未到1 |
| 历史与结构探索 | 不只重复改提示，给工具 / 记忆等保留探索机会 | `History.render()` 默认近期40条；磁盘保留全部记录，模型并非每轮看到全史 |
| 逐修改归因 | 保存假设、预期影响、分数与成本变化 | 同一 bundle 中所有编辑得到同一 ΔS；不是消融实验的因果结论 |
| Prune set | 提示删除近期无收益机制 | 实际作为提案上下文输入，并非选择器直接、强制删除代码 |
| 噪声校准 | 降低偶然高分影响 | 固定配置 δ 优先于 calibration；单次评测的 within-task bootstrap 不是多轮搜索统计保证 |
| 丢失试次计零 | 避免通过破坏困难任务来刷成功率 | 接口依赖适配器补齐；成本均值只取正且可用的 token 计数，分母与得分不同 |
| Git 版本及结果复用 | 可审计、可恢复已完成评测 | Git 分支、JSON frontier、history 非事务更新；异常中断可能需要人工协调状态 |

本次还确认：critic 正则扫描整个 diff，包括删除行，因此删除旧的任务特化文字也可能触发筛查；这是精确检索和上下文理解之间的工程取舍。`accepted_edits()` 记录历史接受事件，并非当前代码中组件的精确存量清单。

## 7. 适用场景

适合已有稳定任务集、可信判分器、可隔离执行环境和评测预算的 Agent 优化；尤其适合工具链、上下文管理和输出交付失败较多的系统。应先把自身 Agent 包成 Domain，再限定一个修改表面。

对于目标频繁变化、好坏难以判定、缺少留出任务或追求低成本即时个人助手的需求，采用前提不足。它也不直接解决权重训练、长期开放任务分布变化及“谁定义业务成功”这些问题。

## 8. 效果、成熟度与采用成本

作者报告的代表性结果：Terminal-Bench 74.2→80.2；未参与选择的 SWE Verified 82.0→83.8；JobBench 36.0→40.7。v3 附录报告任务级配对 bootstrap 和一次独立搜索重复，方向一致，但这是作者证据，并非本次复现。材料内部“最高 OOD +4.3”与 JobBench +4.7 不一致，本文按具体表项表达。[论文 v3](https://arxiv.org/html/2609.24972v3)

根包为0.1.0、Python≥3.10；coding 另需 Harbor / Docker，workspace 和 engineering 使用独立执行环境、MCP 网关、判分器和任务数据。engineering 的 Linux bubblewrap / 仿真工具链不等于 macOS 原样可用。官方也注明并非受支持的 Google 产品。

当前搜索客户端直接调用 AnthropicVertex；仅改变目标 policy 的 LiteLLM 字符串不能把全部搜索角色改成另一供应商。本次没有更换模型或设置任何认证。

默认 coding 为20轮×2候选×89任务×2次，完整候选评测预算量级上限为7,120次任务运行，另有基线、smoke、搜索模型调用和重试。部分候选提前失败会降低次数；这不是实际花费。论文性能增益不能不计探索成本地当作免费提升。

源码成熟度定位为可审计研究框架：核心规则可独立测试，但完整实验所需外部系统多。本次发现无搜索项目配置时，客户端在友好配置检查之前就会因取模零报错；它不否定算法，却说明上手路径仍有工程缺口。

## 9. 上手与验证

本次实际执行：

```sh
PYTHONDONTWRITEBYTECODE=1 python3 projects/google-research--rrsi/tests/test_core.py
PYTHONDONTWRITEBYTECODE=1 python3 research/google-research--rrsi/validate_offline.py
```

首个命令8项通过；第二个命令11组边界探针通过。[输出](validation-results.json)与[方法](validation.md)明确了模拟数据和不能证明的范围。

完整运行仍需依官方文档准备认证、模型、基准及隔离环境，随后按照 `smoke → baseline → run → heldout/OOD` 的顺序验证。本次未执行这些步骤，也未安装依赖或启动网关。当前用户环境中的服务端口必须交由 WTE；不能照抄上游示例的固定端口。

## 10. 可借鉴点与未决问题

优先借鉴 Domain 契约、候选 commit、同时保存正负轨迹、全程审计及独立测试面。若用于企业 Agent，先把成本缺失改为不可接受或显式降级，把版本和元数据做一致性提交，并明确评估集治理；这些是建议，未修改上游。

要改变本次“借鉴并受控验证”的建议，需要一轮与业务 Agent 对齐的等预算对照，测量留出任务的成功率、平均及尾部成本、失败类别和回归。仅运行核心测试，不能确认真实轨迹分析质量、critic 拒绝率或线上净收益。

[源码证据](evidence.md) · [验证记录](validation.md) · [与 STOP 等项目比较](../../comparisons/rsi-open-source/README.md)
