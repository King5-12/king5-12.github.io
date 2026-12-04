---
title: "有实际闭环代码的 RSI 项目：机制与效果比较"
pubDatetime: 2026-10-21T16:33:28+08:00
description: "研究日期：2026-10-17。范围：四个 MIT / Apache 研究项目，加一个采用非商业许可证的公开研究项目。五个仓库均固定完整 commit，源码路径与验证记录见证据。未运行完整自我改进实验，所有效果为作者报告。"
tags: ["comparison"]
---

# 有实际闭环代码的 RSI 项目：机制与效果比较

研究日期：2026-10-17。范围：四个 MIT / Apache 研究项目，加一个采用非商业许可证的公开研究项目。五个仓库均固定完整 commit，源码路径与验证记录见[证据](evidence.md)。未运行完整自我改进实验，所有效果为作者报告。

## 结论与比较口径

在本次核对范围内，DGM、SICA、RRSI、STOP 都具有实际的自修改及迭代继承代码，可以归为有边界的系统级 RSI。HyperAgents 将任务 Agent 与负责修改它的元 Agent 一起开放修改，更直接研究“改进改进过程”；但它采用 CC BY-NC-SA 4.0，应作为公开研究代码单列，不能与 MIT / Apache 项目混为同一采用范围。

“真正实现”在本文指三件事同时存在：自身的某部分实现成为修改对象；结果以代码 / 配置 / 状态持久化；修改后的系统进入后续任务或后续改进过程。另单独判断是否修改了改进算法本身，以及效果能否迁移到留出任务。该操作定义不是领域统一认证。

若要求自主修改全部模型和研发体系，并已证明无限、持续加速进步，本次没有找到可以据此认定完成的项目。以下项目均不能据此宣称实现 AGI。

这些候选部分重叠：DGM / SICA 是自修改编程 Agent；RRSI 是跨领域 harness 优化器；STOP 是最小程序元优化实验；HyperAgents 是任务与元 Agent 共同进化框架。默认场景为理解机制、复现研究及借鉴企业 Agent 的持续改进设计，不做当前编程助手性能排名。

## 深入研究补充（2026-10-17）

[RRSI 单项目报告](../../research/google-research--rrsi/README.md)及[STOP 单项目报告](../../research/microsoft--STOP/README.md)补充真实执行链、接口与离线探针。RRSI默认20轮预算实际由4降到2，历史归因不等于消融因果结论，缺失token统计时相对成本按零处理；STOP确认新版改进器进入下一轮，但非零元效用即记成功，CLI恢复参数存在漏传。这些边界不否定闭环存在，却影响可靠性和复现成本。

## 1. 机制差异

| 项目 | 修改自身什么 | 下一轮如何继承 | 谁决定保留 / 继续探索 | 本文认定的边界 |
| --- | --- | --- | --- | --- |
| [DGM](https://github.com/jennyzzt/dgm) | 编程 Agent 的工具、上下文及执行代码 | 父代补丁链应用到容器；父代 Agent 运行自修改任务 | 固定外层按分数与后代数抽父代；有效候选入多版本 archive | 自修改编程 Agent；外层诊断、选择与档案机制仍有人写定的部分 |
| [SICA](https://github.com/MaximeRobeyns/self_improving_coding_agent) | Agent 代码、工具及编排；改进入口也在 Agent 代码树内 | 复制历史版本为下一代；历史优良 Agent 执行 improve | 固定 runner 评测并分析历史分数；下一代不保证单调更强 | 自指编程系统；实验反馈集较小且反复使用 |
| [RRSI](https://github.com/google-research/rrsi) | 冻结模型外的提示、工具、控制流、Skill、记忆等 harness | 候选 commit 胜出后更新 incumbent，下一轮围绕它继续修改 | 固定 analyst / proposer / critic / selector，加入成本及稳定性约束 | 系统级自改进；未证明提案与选择算法本身也在进化 |
| [STOP](https://github.com/microsoft/STOP) | 调用 LLM 改进程序的 improver 函数本身 | 新 improver 被加载为下一轮 improve_algorithm | 下游程序效用形成 meta utility；失败时回退旧实现 | 对“改进器改自己”的小规模证明；作者也明确区别于 full RSI |
| [HyperAgents](https://github.com/facebookresearch/HyperAgents) | task_agent 与 meta_agent 及可编辑辅助代码 | 父代谱系补丁同时恢复任务与元 Agent，再运行元 Agent | 外层档案及评测；主实验父代选择机制固定 | 更直接涉及元层改进及迁移；基础模型冻结，公开代码附非商业限制 |

五者的递归对象主要在程序及系统层，不能把“开源 RSI”理解成“开源基础模型正在自主更新权重”。源码公开也不表示实验所用底层模型开放权重或可免费调用。

## 2. 对齐后的执行结构

| 环节 | DGM | SICA | RRSI | STOP | HyperAgents |
| --- | --- | --- | --- | --- | --- |
| 输入反馈 | 编程失败轨迹和结果 | 多基准历史与 changelog | 当前版成功 / 失败轨迹、全程修改历史 | 下游算法的效用 | 多领域训练 / 验证结果及历史档案 |
| 候选生成 | 父代编程 Agent 改自身 | 历史最佳 Agent 修改所选起点 | 固定提案器编辑候选 harness | improver 改写 improver | 父代元 Agent 改任务与元代码 |
| 隔离与状态 | Docker、diff 谱系、metadata | Docker、每代代码目录、只读档案 | 每候选 Git worktree、commit、frontier / history | 动态加载函数、结果文件、调用预算 | Docker、diff 谱系、archive / metadata |
| 无效候选 | 丢弃不能继续编辑代码者 | 留下历史结果，后续重选起点 | critic / smoke / 评测门槛拒绝 | 异常或零元效用回退 | 编译及执行状态影响后续有效父代 |
| 后续运行 | 从档案多个分支继续 | 重新选择复制起点和执行改进者 | 从获胜 incumbent 继续 | 用新 improver 再改自己 | 从继承元能力的父代继续 |

上述每列均核对了实际入口、直接实现及下一轮调用者，具体固定链接见[源码证据](evidence.md)。评估执行成功、候选被接受和候选真实泛化是三个不同层次，不能混用。

### DGM：保留进化分支，而非每轮只留最强

真实路径为 `DGM_outer.main → choose_selfimproves → self_improve → filter_compiled → update_archive`。自修改时先恢复父代补丁，再运行该版本 `coding_agent.py --self_improve`，保存新 diff 并评测。默认 archive 保留有效候选，即使它暂时低于父代，也可能成为之后的改进起点。

这种设计获得探索多样性，代价是会花预算在弱分支上。它与“每轮测分后只接受更高分”的贪心优化不同。当前代码的诊断由固定模型和人工设定方向驱动，外层控制器并非整体自主改写。

### SICA：历史较好的 Agent 负责改下一版

真实路径为 `runner.main → run_benchmarks_with_job_queue → run_meta_agent_benchmark → archive.agent_<best_iter>.agent_code improve`。源码有两个选择：`select_base_agent` 决定复制哪个版本作为修改起点；`get_best_agent_iteration` 决定谁执行修改。两者不一定相同。

收益是可借鉴历史强版本，避免只能接着失败版本继续；代价是反复围绕同一反馈集搜索，容易形成路径依赖。公开 runner 当前默认每个 benchmark 抽 18 题，论文则描述 50 题子集，直接运行 HEAD 不能视为论文配置已复原。

### RRSI：优先解决“自我优化把评测刷高”的问题

真实路径为 `rrsi.main → driver.drive → Run.round → analyze / propose / review / evaluate → select_round → fast_forward`。候选修改数量随轮次收紧；历史记录保留成功和失败假设；critic 检查任务特化内容；选择规则控制性能退化与 token 增长。若没有合格候选，保留原版。

这些约束有利于可归因、可回滚和成本控制。它们是启发式及测量门槛，不能保证消除泄漏或统计过拟合；当前 analyst / proposer / selector 不在目标 harness 修改表面内，因此更适合称为有边界的 harness 自优化。

### STOP：把“改进器”当作待优化程序

真实路径为 `run_improver_main → attempt_algorithm_improvement → improve_algorithm → meta_utility → 下游程序效用`；随后 `temp_override` 将新 improver 代码构造为下一轮的改进函数。元目标衡量的是它帮助其他程序改善的能力。

这是理解递归原理最小、清楚的样本。它不是完整通用 Agent 平台；当前代码复核非零元效用后即可记录成功，不提供严格的新旧收益单调比较。故“有递归闭环”仍不等于“每一代必然更好”。

### HyperAgents：任务代码与元代码一起继承

真实路径为 `generate_loop → generate → 应用父代谱系补丁 → run_meta_agent.main → MetaAgent.forward → 导出 diff → 评测 / archive`。因为恢复谱系发生在导入、运行 `meta_agent` 之前，下一轮使用的元 Agent 也可以是改进后的版本。

这使跨领域的改进策略成为可学习对象。评估领域 `domains/` 的修改在导出前重置；主实验父代选择仍是固定机制，额外的可改父代选择选项不能与主实验效果混写。它不意味着系统允许修改所有外部评价标准。

## 3. 作者报告的效果与限制

这些结果在不同年份、模型、任务及资源约束下获得，以下箭头只用于各项目内部前后比较，不支持跨行排名。

| 项目 | 结果 | 实验条件和必须保留的解释 |
| --- | --- | --- |
| DGM | SWE-bench 20.0%→50.0%；完整 Polyglot 14.2%→30.7% | 80 次迭代；SWE 使用分阶段子集，较强候选扩至 200 题，不能写成完整 Verified 榜单。Polyglot 使用 pass@1，不能直接对比官方 pass@2。作者估计一次 SWE 运行约 22,000 美元 |
| SICA | SWE-Bench Verified 子集 17%→最高 53%，末代 51%；LiveCodeBench 65%→71% | SWE / LCB 各固定 50 题；15 次迭代 API 费用约 7,000 美元；五分钟等预算约束使工具效率对分数影响很大，不是纯推理能力增长 |
| RRSI | Terminal-Bench 2.1 74.2→80.2；OOD SWE-bench Verified 82.0→83.8；OOD JobBench 36.0→40.7 | 主配置冻结 Claude Opus 4.8；Terminal-Bench 是 evolve 集，SWE / JobBench 未参与该领域选择。强基线上增益较小也可能有价值，但依赖原论文配置 |
| STOP | 元改进后迁移到 3SAT：21.2%→75.1%；Maxcut：58.7%→74.2% | 由 LPN 优化得到的 improver 在五个新下游任务上的元效用；百分数是任务定义下的归一化效用，不是全部题型的统一准确率；原实验 GPT-4 |
| HyperAgents | 完整 Polyglot pass@1 8.4%→26.7%；论文审稿测试准确率达 71%；迁移元 Agent 后，50 轮在 IMO 评分测试上达 63% | 五次运行的中位数；审稿初始零分与缺少输出解析有关，不能解读为模型从零获得审稿知识；对人工适配 DGM 的某些优势未显著 |

数据来源：[DGM v1 §4、附录 B](https://arxiv.org/html/2505.22954v1)；[SICA v2 实验与限制](https://arxiv.org/html/2504.15228v2)；[RRSI v3 表 1](https://arxiv.org/html/2609.24972v3)及[当前 README](https://github.com/google-research/rrsi/blob/be50316e1db05914068a973f322770ef08ed7ba1/README.md)；[STOP v3 表 1](https://arxiv.org/pdf/2310.02304v3)；[HyperAgents v1 §5](https://arxiv.org/html/2603.19461v1)。

RRSI 数值注意：v3 摘要称 OOD 最高 +4.3，而正文表 1 和当前 README 的 JobBench 给出 +4.7。本文按具体表项报告，并保留这个材料内部不一致。它关于 token 节省的参照是未正则化的进化版本，不能改写为相对原始 Agent 全面降本。

## 4. 什么证据能支持多强的 RSI 主张

| 要证明的事 | 本次看到的支持 | 尚不能推出 |
| --- | --- | --- |
| 能修改自身并继承 | 五个项目都有实际代码链路 | 每个候选一定能运行或优于前代 |
| 自修改提升任务表现 | 各项目作者提供前后对照 | 独立团队已复现本次 HEAD 的效果 |
| 修改能迁移 | DGM 的模型 / 语言迁移；RRSI 留出领域；STOP 下游迁移；HyperAgents 元能力迁移 | 任意未知任务都能迁移 |
| 改进过程本身变得更有效 | STOP 的元目标；HyperAgents 的元 Agent 与 imp@k 对照 | 全系统已经获得持续加速的研发能力 |
| 无限、加速、完全自主进化 | 本次材料不足 | RSI 已消除模型、评价、算力及现实实验瓶颈 |

RRSI 的分布外验证更贴近“改完之后是否仍有用”；HyperAgents 的元迁移实验更贴近“是否学会了如何改进”。这是研究问题不同，不应将它们简化成同一张效果排行榜。

## 5. 选型建议

| 场景 | 优先看谁 | 实际收益与采用条件 |
| --- | --- | --- |
| 先把递归原理看懂，自己实现小实验 | STOP | 目标和代码量较集中；需要更新旧模型接口，不能当现代完整运行平台 |
| 研究自修改编程 Agent 和多分支探索 | DGM | diff 谱系及 archive 清楚；需要 Docker、基准环境及较高评测预算 |
| 研究工具、上下文和 Agent 编排如何被自动改进 | SICA | 能跟踪每代工具变化与执行者选择；先对齐任务规模、超时与费用配置 |
| 将现有业务 Agent 纳入有评估门槛的改进流程 | RRSI | 优先借鉴 Domain 适配、独立候选、成本 / 退化门槛及留出测试；不是安装后即可自动改善所有业务 |
| 研究“改进器本身如何进化”及跨领域元迁移 | HyperAgents | 元代码可继承，实验设计更直接；非商业许可证限制需要单列考虑 |
| 选择可商用采用的基础代码 | 先评估 RRSI / DGM / SICA / STOP | 根许可证分别为 Apache / MIT；仍需核对第三方代码与模型、数据依赖；HyperAgents 不进入这个默认候选集 |

RRSI 值得优先借鉴工程控制方式，HyperAgents 值得优先阅读元递归实验，STOP 适合作为原理起点。这里的建议基于设计匹配，不代表已经验证其在用户业务上的成功率。

## 6. 上轮提到的其他工作，为什么没有直接列为已核实开源 RSI

- **AIDE²**：论文及官方文章描述的闭环很相关，但本次尚未核实到与实验完全对应的公开实现和进化版本。公开的 AIDE、Weco CLI 与 AIDE² 是不同范围，不能把 AIDE² 结果直接归给它们。[AIDE² 论文](https://arxiv.org/html/2609.26457v1) · [官方实验文章](https://www.weco.ai/blog/first-evidence-of-recursive-self-improvement) · [Weco 公开仓库](https://github.com/WecoAI)
- **MetaRSI / RSI-Harness**：论文范围包含数据、模型及 harness 等算子；公开 RSI-Harness README 主要展示 Genome 配置和从历史生成 harness。本文未完成其实现审计，不判为不支持，也不把一个公开 runtime 等同于全部论文实验已可复现。[RSI-Harness](https://github.com/CosmosMind-ai/RSI-Harness)
- **Memento 3**：上轮只核对了论文摘要；本次未做对应官方仓库的源码核验，因此暂不进入“已核实闭环代码”主表。
- 其他优化器、记忆系统或自反思 Agent：能优化外部程序、保存经验或自动重试，本身不充分证明 RSI；要继续核对其改进产物是否重新进入改进器或后续系统。

这些是本次核查边界，不是穷尽清单，也不是按热度淘汰其他项目。

## 7. 验证与可复现边界

已下载五个独立仓库并固定 commit；跟踪 25 处实现证据，涉及 16 个唯一 Python 文件；RRSI 的 8 项无模型核心测试全部通过。完整链接、上游提交日期、许可证和验证命令见[证据文件](evidence.md)。

未安装上游依赖、启动服务、构建 Docker 或发起模型调用；没有运行完整 RSI 或统一基准。因此“实际效果”在本报告中指作者公开实验结果，而非本机复现实测。四个较早项目的旧模型及运行依赖还可能影响今天的复现成本。

下一步若做本地试验，应只选一个机制、固定模型和总预算，分离改进集、验证集和最终测试集，同时测量成功率、成本与退化。RRSI 当前 coding 默认配置仅候选全量评测就可能达到 7,120 次任务运行，正式启动前应先缩小为有统计意义的受控实验。

[概念说明：RSI、Agent 与 AGI](../../research/recursive-self-improvement/README.md) · [比较索引](../INDEX.md)
