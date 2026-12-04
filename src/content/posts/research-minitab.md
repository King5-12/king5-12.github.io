---
title: "Minitab 深入研究：统计质量工具、DOE 与产品集成边界"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "可以把 Minitab 理解成工厂质量和工艺团队的“统计诊断工作台”。好比产线良率突然波动、想调参数又怕白做实验：它不只是提供一堆统计公式，而是把工程问题串成可操作、可解释的工作流——先检查测量尺子准不准（测量系统分析 MSA），再看产线稳不稳、能不能达标（SPC 与过程能力），最后用更少试验找出关"
tags: ["research"]
---

# Minitab 深入研究：统计质量工具、DOE 与产品集成边界

## 结论摘要

可以把 Minitab 理解成工厂质量和工艺团队的“统计诊断工作台”。好比产线良率突然波动、想调参数又怕白做实验：它不只是提供一堆统计公式，而是把工程问题串成可操作、可解释的工作流——先检查测量尺子准不准（测量系统分析 MSA），再看产线稳不稳、能不能达标（SPC 与过程能力），最后用更少试验找出关键因素和参数组合（实验设计 DOE），把模型诊断和图表一起给出来指导工艺改善。其主要价值来自统计方法、工程术语、诊断和结果呈现的组合，而不能仅以算法数量衡量。[S01]、[S03]、[S04]

面向质量工程师、工艺工程师和六西格玛团队，建议优先用真实业务数据验证 MSA、能力分析和 DOE 三条路径；对于无人值守的服务器分析、嵌入式统计服务和大规模在线闭环控制，当前资料不足以确认单独购买 Statistical Software 就能满足，应先核实对应接口与产品。[S10]、[S11]、[S16]

**证据边界：这是商业闭源产品的产品、方法与集成专题研究，覆盖本仓库十项研究内容，但不属于完成了源码追踪的开源标准研究。** 本次查阅官方方法、操作示例、系统要求、产品和法律页面，并做三组独立数学核算；没有安装、登录、运行或逆向 Minitab，也没有证明其内核数值实现、云端部署架构或生产可靠性。

## 1. 对象与资料卡

| 项目 | 本次范围 |
| --- | --- |
| 对象 | Minitab Statistical Software 为核心；补充 Solution Center、Workspace、Engage、Connect 与 Real-Time SPC 的职责边界 |
| 标识 | `minitab`，商业产品例外，不能构造不存在的 owner/repo |
| 日期 | 2026-10-18，Asia/Shanghai |
| 版本依据 | 官方当前系统要求明确标注 **22.5 Desktop**；云端及无版本帮助文档按查询日期记录，不能认定与某个桌面构建完全相同 [S02] |
| 源码及 commit | 不适用：本次未取得 Statistical Software 内核源码，不登记虚构 commit |
| 许可依据 | 官方法律入口将产品列入软件订阅协议；具体权利和交付以适用合同为准 [S19] |
| 可见开放组件 | 官方发布的 `mtbpy` 在 PyPI 标注 MIT；这只涉及 Python 桥接包，不代表 Statistical Software 开源 [S18] |
| 深度 | 公开资料与统计机制深入研究；核心内部实现和软件实测未完成 |
| 默认问题 | 产品解决什么问题、方法怎样工作、如何集成、什么条件下值得采用、哪些产品设计值得借鉴 |

公开资料采用官方来源；在线页面可能继续变更。没有可冻结的内核 commit，本报告中的版本记录不能提供源码级可复现保证。

## 2. 它解决什么问题

| 场景 | 工程问题 | Minitab 的作用 | 价值和前提 |
| --- | --- | --- | --- |
| 测量系统分析 MSA | 看到的波动来自零件，还是量具和操作员？ | Gage R&R 等方法分解变差 | 先评估测量可信度，避免后续优化被测量误差主导 [S04] |
| 过程监控 SPC | 工艺在正常波动，还是出现特殊原因？ | 控制图与诊断 | 帮助定位需要调查的异常；有图表不等于已建立现场响应流程 [S01]、[S16] |
| 能力分析 | 稳定过程是否能满足规格？ | 对比规格与组内、整体变差 | 帮助解释改善空间；依赖采样、稳定性和分布条件 [S05]、[S06]、[S07] |
| 实验设计 DOE | 试验昂贵，多个因素和交互作用怎样识别？ | 设计、别名结构、建模及响应优化 | 用实验结构控制可估计性与成本；仍需真实执行实验 [S08]、[S09]、[S12] |
| 改善项目 | 分析结果如何放进团队改善流程？ | Workspace 的工具模板、Engage 的项目机制 | 属于更广产品组合，不能仅凭同一品牌推定许可覆盖 [S14]、[S15] |

本报告将“统计计算正确”“数据能回答业务问题”“建议可执行”作为不同判断。软件能生成 p 值，并不能补足错误的抽样、因素混杂或缺失的过程知识；这是根据方法前提形成的分析判断。

## 3. 能力及产品边界

| 能力 | 提供方式 | 核对深度与采用边界 |
| --- | --- | --- |
| 检验、回归、ANOVA、时间序列、可靠性 | Statistical Software 的分析能力 | 已查官方功能和产品说明；未逐项实测 [S01]、[S03] |
| MSA、控制图、能力分析 | Statistical Software 的质量工具 | 深入核对 Gage R&R 示例、能力分析前提和公式 [S04]、[S05]、[S06]、[S07] |
| 筛选、因子、响应曲面、混料等 DOE | 主产品 DOE 功能；Assistant 是其中的受限引导路径 | 核对因子分析示例、模型矩阵与 Assistant 方法；不能把 Assistant 限制推广为全部 DOE 限制 [S01]、[S08]、[S09]、[S10] |
| 多响应参数优化 | 基于已拟合模型的 Response Optimizer | 核对单项与综合 desirability；不构成实际工艺最优保证 [S12] |
| 预测分析与机器学习 | Predictive Analytics 模块及套餐相关 | 官方将扩展能力关联到模块；应核对具体算法授权 [S01]、[S13] |
| 数据准备、关联数据刷新、仪表盘 | Solution Center 的 Data Center、Dashboards 等 | 核对组件间数据流；不是已经证明所有项目使用同一份实时数据 [S13]、[S20]、[S21] |
| AI 导航、方法选择及结果解释 | 云端 Statistical Software 的 AI 功能 | 2026 年 2 月发行说明有明确记录；未测试准确性或自动执行权限 [S22] |
| Python / R | 桌面外部语言集成 | Python 深入到 `PYSC`、`mtbpy` 读数据及回传结果；R 仅核对官方支持入口 [S10]、[S11] |
| 在线生产监测与数据流入 | Real-Time SPC / Connect | 官方给出独立 API 和数据流能力，不应套用为 Statistical Software 的 HTTP API [S16]、[S17] |
| 统一云端入口 | Solution Center | 显示本订阅可用工具；统一入口不等于所有模块已购买 [S13]、[S21] |

传统 Assistant 和生成式 AI 需要分开理解：前者具有公开的受约束统计工作流与检查规则；后者增加自然语言交互。二者不能互相作为准确性或功能覆盖的证明。[S09]、[S22]

## 4. 可确认的产品与集成结构

[产品与集成边界图](assets/architecture.html)。这是基于公开接口整理的逻辑结构，不是官方内部部署图。没有证据支持其后端采用何种微服务、数据库、调度系统或数值库，因此图中不画这些组件。

```mermaid
flowchart LR
  subgraph Cloud[Solution Center · 云端公开数据流]
    Src[数据源与导入] --> DC[Data Center 数据准备]
    DC --> WebStat[Statistical Software 分析项目]
    DC --> Dash[Dashboards 仪表盘]
  end
  subgraph Desktop[Statistical Software · 桌面 Python 集成]
    WS[活动工作表] --> Py[Python + mtbpy / PYSC]
    Py --> Out[Minitab 输出区]
  end
```

| 边界 | 数据 / 状态及职责 | 已确认关系 |
| --- | --- | --- |
| 桌面分析项目 | 工作表数据、分析及输出 | Python 可从活动工作表取列、常量、矩阵，并向输出区添加结果 [S11] |
| 桌面扩展进程 | 用户准备的 Python 环境与依赖 | 从 Minitab 通过 `PYSC` 调用；不是 Python 任意环境均已验证 [S10] |
| 云端数据准备 | Data Center 数据及准备步骤 | 准备后的数据可送入分析项目或仪表盘 [S20] |
| 云端连接与文件 | 支持的在线数据源与文件存储 | 项目可以刷新关联数据；权限及工具可见性受订阅影响 [S21] |
| 改善管理 | 模板、过程图和项目资料 | Engage 支持接收统计输出或嵌入 Minitab 文件 [S15] |
| 生产监测 | 站点观测、过程量和输出量 | Real-Time SPC API 向站点数据表流入观测 [S16] |

系统要求明确区分形态：22.5 桌面版要求 Windows 11、64 位 x86，ARM 不在支持范围；Web 要联网，列出的浏览器是 Chrome、Chromium Edge、Safari。对当前 macOS 使用者，优先评估 Web；如果任务依赖桌面 Python 集成，应另外准备受支持环境，不能假定 Web 有相同集成。[S02]、[S10]

可复现分析还需保留输入数据、列类型、缺失处理、分组、模型项、估计选项及软件版本。仅保存一张结果图不足以重建分析；这是工程建议，而非已证明的产品审计机制。

## 5. 三条核心路径与统计机制

[可阅读的 HTML 核心执行流程图](assets/core-flow.html)基于官方公开文档串联质量工程与 DOE 主路径（8 个节点），展示从 MSA 测量验证、SPC 与过程能力判稳，到 DOE 设计、随机执行、模型联合诊断（含异常时修订/追加实验的迭代环）以及多响应优化与现场确认的完整闭环。

```mermaid
flowchart TD
  MSA[验证测量系统 MSA / Gage R&R] --> Cap[SPC 判稳与过程能力 Cp/Cpk, Pp/Ppk]
  Cap --> Design[选择 DOE 设计与检查别名结构]
  Design --> Run[按随机顺序执行试验并回填]
  Run --> Fit[拟合模型与联合诊断: ANOVA / 残差 / 预测 R²]
  Fit -. 发现曲率或残差异常 .-> Iterate[修订模型或追加实验点]
  Iterate -. 迭代 .-> Design
  Fit --> Opt[多响应参数优化: 综合满意度 D]
  Opt --> Confirm[现场确认实验与工艺固化]
```

### 5.1 DOE：设计结构 → 测量 → 模型诊断 → 优化

以下是根据官方操作、方法文档和示例连接起来的工作路径；并未在本机执行菜单，也不是闭源函数调用栈。

| 阶段 | 输入与操作 | 输出 / 状态 | 失败或误读边界 |
| --- | --- | --- | --- |
| 定义问题 | 确定响应、可控因素、范围、不可随意改变的因素 | 实验目标与可执行范围 | 历史相关性无法直接给出干预效果，须控制实验条件，属方法分析 |
| 选择设计 | 因素数、预算、分辨率及生成元 | 运行表、别名结构 | 减少试验次数可能使效应不可区分；应检查具体别名 [S08] |
| 执行及回填 | 按实际运行顺序做试验，将响应匹配回设计 | 工作表中的因素和观测 | 把测量值按标准顺序误填到随机运行顺序，会破坏数据含义，属工程风险推断 |
| 拟合 | 官方示例从 `Stat > DOE > Factorial > Analyze Factorial Design` 进入，选择响应、模型项和协变量 | 系数、ANOVA、模型摘要与残差图 | 需同时看残差和预测指标 [S23] |
| 诊断及追加 | 对混杂、残差、曲率及模型复杂度判断 | 修订模型或追加实验 | 中心点可发现曲率，不能单凭中心点估计完整二次曲面 [S09] |
| 参数优化 | 已拟合响应模型、目标与相对重要性 | 候选因素设置和满意度 | 这是模型与偏好的最优；确认实验仍是独立环节 [S12] |

**设计为什么比套一个回归模型更重要。** 官方生成元示例以 9 个因素、32 次试验代替 512 次全因子试验，并通过定制生成元保护涉及 A 或 B 的二因素交互作用。其分辨率 IV 并不表示其他二因素交互作用都能分开估计。本次独立枚举了 32 行设计，确认 21 个二因素项处在别名组中，例如 `CD = EJ = GH`；涉及 A/B 的 15 个二因素项未与其他二因素项重合。这里的结论只涉及该设计结构，不意味着这些项不会与更高阶效应混杂。[S08] 核算见 [math-results.json](math-results.json)。

**模型怎样组织。** 因子分析方法文档明确由因素和模型项形成设计矩阵，组织常数、协变量、区组、因素与交互项；多水平分类因素需要多个编码列。裂区设计有不同误差结构，文档还明确该路径不分析二元响应裂区设计。因而复现时必须对齐编码、模型项和误差项，不能只比较系数表。[S24]

**高拟合度不够。** 官方保温材料示例含 16 个观测、模型 11 个自由度、误差仅 4 个自由度。其 R²=98.02%，调整 R²=92.57%，预测 R²=70.86%。我的判断是：这是提醒团队检查模型复杂度与样本外预测的好例子，不能将漂亮的拟合度直接用作工艺推荐信心；这些数值来自官方输出，本次未重新拟合数据。[S23]

### 5.2 过程能力：规格、稳定性与变差口径

正常能力分析需要连续数据、合理子组、稳定过程和适当的分布假设。官方建议尽量获得至少 100 个观测并覆盖足够时间；这是一项指南，不能解释成“达到 100 就有效”的机械门槛。[S05]

在默认六倍标准差跨度、双侧规格下，可用以下关系理解：

- `Cp = (USL − LSL) / (6 × σwithin)`：比较规格宽度和组内变差。
- `Cpk = min(USL − μ, μ − LSL) / (3 × σwithin)`：加入偏心影响。[S06]
- `Pp`、`Ppk` 对应采用整体标准差的能力度量；与 C 系列的差异不能只理解成名称不同。[S07]

教学假设：LSL=9、USL=11、均值=10.2、组内标准差=0.2、整体标准差=0.4。独立核算得到 Cp≈1.667、Cpk≈1.333、Ppk≈0.667。同一批规格和均值可以同时呈现良好的潜在能力与较差的整体表现；具体是否合格由合同和工艺要求决定，不在本报告设统一门槛。

该例的两个标准差是预先给定的，没有验证 Minitab 如何从原始数据估计它们。对齐其他软件时，应核对分组、偏差校正、估计方法、变换和缺失值，而非只核对末位小数。非正态能力分析还可涉及 Z-score 或 ISO 口径，公式不同不能直接归因于软件算错。[S06]、[S25]

### 5.3 MSA：不要混用贡献比例与研究变差比例

官方交叉 Gage R&R 示例用 10 个零件、3 名操作员、每人每件 3 次测量，采用 ANOVA。结果中，总 Gage R&R 的方差贡献为 7.76%，而研究变差百分比为 27.86%，可区分类别数为 4。这些量的分母和含义不同，不能只摘一个较小百分比宣布测量系统合格。[S04]

采用建议：先把零件、人员、重复测量和顺序设计清楚，再判断测量误差是否足以支撑后续能力与 DOE 结论。交叉设计的前提不能直接套到无法重复测量的破坏性检验；这是需要另选设计的问题，本次没有展开该分支。

## 6. 关键产品设计与取舍

| 设计 | 机制及收益 | 代价与成立条件 |
| --- | --- | --- |
| 受约束的统计向导 | Assistant DOE 用顺序试验和数据检查引导选型，减少用户面对全部统计选项的负担 [S09] | 向导覆盖主产品 DOE 的子集；其推荐假设不适合所有实验问题 |
| 分析伴随诊断 | 系数、残差、预测指标、别名一起解释结果 [S23]、[S24] | 使用者仍需理解诊断，不能以绿色提示替代业务判断 |
| 多响应转为统一偏好 | 各响应映射到 0–1 满意度，再以带重要性的几何平均形成综合满意度 [S12] | 目标和偏好由人定义；不同偏好可能改变结果，也不自动证明全局最优 |
| 统计 UI 与外部语言桥接 | Python 承担自定义计算，再将表和图回传统一输出区 [S10]、[S11] | Python 环境、依赖和路径成为维护成本，Web 等价能力未确认 |
| 把分析扩展到改善协作 | Workspace/Engage 提供工具及项目上下文 [S14]、[S15] | 实际成本包括跨产品许可、模板与团队流程，不只是统计软件采购 |

Assistant 的公开 DOE 路线是：较多因素先筛选，缩小到少数因素后建模，检测曲率后追加点，再优化。白皮书还说明保持模型层级的向后选择。该流程适合借鉴为“工具显式输出下一步证据需求”的产品设计，但文档描述不能作为当前所有版本逐行实现一致的证明。[S09]

对多响应优化，独立教学核算用 d₁=0.9、d₂=0.8、相同重要性得到 D≈0.848528。它只是验证几何平均的含义，没有运行 Minitab 优化器或检查搜索算法。若某个正重要性的响应满意度为零，综合满意度也为零；因此它具有约束不能被其他目标完全抵消的效果。[S12]

## 7. 场景选择

| 需求 | 判断 | 理由及前提 |
| --- | --- | --- |
| 工厂质量 / 工艺工程师做 MSA、SPC、能力分析 | 值得试用 | 官方工具与任务匹配；需先确认数据与统计口径 |
| 试验成本高，需要筛选和研究交互作用 | 值得深入验证 DOE | 可明确试验设计的成本与混杂取舍；实验执行能力是前提 |
| 六西格玛教学与标准化团队分析 | 较适合 | 公开示例及引导能降低入门负担，属产品设计推断 |
| macOS 团队偶尔做统计 | 有条件适合 Web | 浏览器与网络可用；先核对目标分析及桌面扩展差异 [S02] |
| 已有 Python 数据工程，工程师需要交互分析 | 可做互补 | 有文档化桌面桥接，但应先跑通真实脚本 [S10]、[S11] |
| 生产线持续采集、监控和响应 | 评估 Real-Time SPC / Connect | 需要单独核实数据源、延迟、授权、报警与现场职责 [S16]、[S17] |
| 自研 Agent 的服务器端统计执行器 | 当前不能直接确定 | 已查接口不足以证明主产品提供通用无头 API、并发授权和容器运行能力 |
| 必须获得内核源码并自由修改 | 不能按开源组件路线采用 | 商业许可产品；开放桥接包不能替代内核 [S18]、[S19] |
| 强制离线且只使用 macOS / ARM | 当前产品形态不匹配 | 桌面 x86 Windows 与 Web 联网要求构成约束 [S02] |

这些判断是基于能力和环境的条件化分析，不是跨产品性能排名。没有进行 JMP、R、Python 或其他统计软件的等口径横评。

## 8. 成熟度、局限与采用成本

公开方法文档、完整操作示例、外部语言 API 与新版系统要求构成可维护产品的正面信号。当前更新页面还列出非参数能力分析、EMP 测量评估及自动能力分析等方向；这些是功能演进证据，不证明数值误差水平、可靠性或业务收益。[S03]、[S26]

采用成本应分为五项：具体用户及模块的许可；工程师的统计训练；数据整理和测量系统改进；Python 环境及跨系统集成；分析结果进入工艺变更和持续监控的流程。未获取地区报价、具体合同或真实数据规模，本报告不报总价，不推测席位数和采购折扣。

尚未确认：主产品无头执行及再分发权、云端数据驻留及 AI 数据处理细节、审计及企业身份契约、数据规模上限、复杂分析性能、项目文件跨版本往返损失、断网或连接刷新冲突时的一致性行为。不能由“商业产品成熟”推导这些约束必然满足。

## 9. 上手路径与实际验证

### 建议的最小试用路径（未执行）

1. 确认目标是桌面 22.5 还是 Web，并核对实际订阅工具及模块。
2. 用官方 `InsulationProperties.MWX` 按示例选择 Strength、二阶模型项、MeasTemp 协变量和四合一残差图。比较完整模型、简化模型和预测指标，不只看 R²。[S23]
3. 用自己的质量数据保留时间及合理子组，先看稳定性，再运行合适的能力分析；记录估计方法和输出区间。[S05]、[S06]、[S07]
4. 若需 Python，在受支持桌面环境装配 Python 与 `mtbpy`，先跑官方 `PYSC "test.py"`，再验证读取列、返回表和图。记录包版本及文件路径。[S10]、[S11]
5. 若需生产实时监控，另开 Real-Time SPC 的接口和站点配置验证，不把桌面成功等同于生产接入。[S16]

### 本次已做什么

| 验证 | 结果 | 不能证明什么 |
| --- | --- | --- |
| 官方资料交叉核对 | 核对产品形态、核心方法、操作示例和集成 API | 不能证明购买后的租户权限或所有版本行为 |
| 分数因子设计独立枚举 | 32 行；15 个受保护二因素项；21 个有二因素别名的项 | 没有运行产品设计生成器或核查随机顺序 |
| 能力公式独立核算 | Cp、Cpk、Ppk 与教学预期一致 | 没有从原始数据估计标准差，没有验证产品数值输出 |
| 满意度独立核算 | 两目标等重要性几何平均正确 | 没有调用优化器或验证其搜索收敛 |
| 图表结构及报告链接 | 见 [验证记录](validation.md) | 静态结构检查不等于浏览器视觉验收 |

核算代码 [verify_math.py](verify_math.py) 仅用 Python 标准库，结果见 [math-results.json](math-results.json)。没有安装第三方依赖、启动服务、修改外部系统或运行 Minitab。复跑：`python3 research/minitab/verify_math.py`（从本研究仓库根目录）。

## 10. 对采用与自研的启示

建议把 Minitab 放在“质量工程师的统计分析与试验设计工作台”位置评估，先用一个实际 MSA、一个过程能力研究和一个 DOE 问题判断采用价值。若目标是将统计能力接入自研平台，先确认接口和授权，再决定以桥接、文件交换、独立在线产品还是自研统计服务实现。

可借鉴的产品思路包括：以工程问题路由到统计方法；把输入约束和诊断与结果一起保存；把实验设计、模型、解释与下一次实验串起来；用业务目标和可解释偏好组织优化。若用于 Agent，建议让确定性计算工具返回数值和诊断，让模型负责提问及解释，并把未满足的前提显式暴露。以上是设计推断，不是声称 Minitab 已公开这种 Agent 架构。

会改变建议的三个关键问题：

1. 实际用户最需要的是离线工程分析、云端协作还是生产在线控制？这决定产品和部署边界。
2. 真实数据的测量误差、抽样与实验执行是否支持方法假设？这决定统计结论是否可用。
3. 所需接口、模块、数据处理条款与许可是否能在目标环境落地？这决定采购和集成路线。

## 官方来源索引

以下均于 2026-10-18 查询；未标明版本者为当日在线文档。引用表示资料核对，不表示运行验证。

- [S01 产品定位及主要分析能力](https://www.minitab.com/en-us/products/minitab/)
- [S02 系统要求，明确 22.5 Desktop 与 Web](https://www.minitab.com/en-us/products/minitab/system-requirements/)
- [S03 功能清单](https://www.minitab.com/en-us/products/minitab/features/)
- [S04 Crossed Gage R&R 示例](https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/measurement-system-analysis/how-to/gage-study/crossed-gage-r-r-study/before-you-start/example/)
- [S05 正态能力分析的数据前提](https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/before-you-start/data-considerations/)
- [S06 潜在能力指标方法与公式](https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/methods-and-formulas/potential-capability/)
- [S07 整体能力指标方法与公式](https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/methods-and-formulas/overall-capability/)
- [S08 指定生成元的因子设计示例](https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/create-factorial-design/create-2-level-factorial-specify-generators/before-you-start/example/)
- [S09 Assistant DOE 白皮书，15 页，文件未见可固定构建号](https://support.minitab.com/minitab/media/pdfs/translate/Assistant_DOE.pdf)
- [S10 Python 安装及 PYSC 入口](https://support.minitab.com/en-us/minitab/integration/python-integration-guide/install-python-and-mtbpy/)
- [S11 Python API Reference](https://support.minitab.com/en-us/minitab/integration/python-integration-guide/python-api-reference/)
- [S12 单项与综合满意度](https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/using-fitted-models/supporting-topics/response-optimization/what-are-individual-desirability-and-composite-desirability/)
- [S13 Solution Center 产品组合](https://www.minitab.com/en-us/products/minitab-solution-center/)
- [S14 Workspace 更新与云端入口](https://support.minitab.com/en-us/workspace/what-s-new/)
- [S15 Engage 产品](https://www.minitab.com/en-us/products/engage/)
- [S16 Real-Time SPC API](https://support.minitab.com/en-us/real-time-spc/api-access/the-real-time-spc-api/)
- [S17 Real-Time SPC 产品功能](https://www.minitab.com/en-us/products/real-time-spc/features/)
- [S18 官方 mtbpy 包及 MIT 许可元数据](https://pypi.org/project/mtbpy/)
- [S19 商业产品法律与订阅协议入口](https://www.minitab.com/en-us/legal/)
- [S20 Data Center](https://support.minitab.com/en-us/minitab-solution-center/data-prep/data-pipeline/minitab-data-center/)
- [S21 Solution Center 连接、文件和刷新说明](https://support.minitab.com/en-us/minitab-solution-center/overview/)
- [S22 2026 年 2 月 Solution Center 发行说明](https://customer.minitab.com/content/dam/www/en/uploadedfiles/documents/readme/MinitabSolutionCenter_February_2026_EN.pdf)
- [S23 Analyze Factorial Design 操作及数值示例](https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/analyze-factorial-design/before-you-start/example/)
- [S24 因子分析设计矩阵及模型方法](https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/analyze-factorial-design/methods-and-formulas/model-information/)
- [S25 非正态能力分析公式及 Z-score / ISO 口径](https://support.minitab.com/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/nonnormal-capability-analysis/methods-and-formulas/overall-capability/)
- [S26 当前新增功能说明](https://www.minitab.com/en-us/products/minitab/whats-new/)

[S01]: https://www.minitab.com/en-us/products/minitab/
[S02]: https://www.minitab.com/en-us/products/minitab/system-requirements/
[S03]: https://www.minitab.com/en-us/products/minitab/features/
[S04]: https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/measurement-system-analysis/how-to/gage-study/crossed-gage-r-r-study/before-you-start/example/
[S05]: https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/before-you-start/data-considerations/
[S06]: https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/methods-and-formulas/potential-capability/
[S07]: https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/normal-capability-analysis/methods-and-formulas/overall-capability/
[S08]: https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/create-factorial-design/create-2-level-factorial-specify-generators/before-you-start/example/
[S09]: https://support.minitab.com/minitab/media/pdfs/translate/Assistant_DOE.pdf
[S10]: https://support.minitab.com/en-us/minitab/integration/python-integration-guide/install-python-and-mtbpy/
[S11]: https://support.minitab.com/en-us/minitab/integration/python-integration-guide/python-api-reference/
[S12]: https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/using-fitted-models/supporting-topics/response-optimization/what-are-individual-desirability-and-composite-desirability/
[S13]: https://www.minitab.com/en-us/products/minitab-solution-center/
[S14]: https://support.minitab.com/en-us/workspace/what-s-new/
[S15]: https://www.minitab.com/en-us/products/engage/
[S16]: https://support.minitab.com/en-us/real-time-spc/api-access/the-real-time-spc-api/
[S17]: https://www.minitab.com/en-us/products/real-time-spc/features/
[S18]: https://pypi.org/project/mtbpy/
[S19]: https://www.minitab.com/en-us/legal/
[S20]: https://support.minitab.com/en-us/minitab-solution-center/data-prep/data-pipeline/minitab-data-center/
[S21]: https://support.minitab.com/en-us/minitab-solution-center/overview/
[S22]: https://customer.minitab.com/content/dam/www/en/uploadedfiles/documents/readme/MinitabSolutionCenter_February_2026_EN.pdf
[S23]: https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/analyze-factorial-design/before-you-start/example/
[S24]: https://support.minitab.com/en-us/minitab/help-and-how-to/statistical-modeling/doe/how-to/factorial/analyze-factorial-design/methods-and-formulas/model-information/
[S25]: https://support.minitab.com/minitab/help-and-how-to/quality-and-process-improvement/capability-analysis/how-to/capability-analysis/nonnormal-capability-analysis/methods-and-formulas/overall-capability/
[S26]: https://www.minitab.com/en-us/products/minitab/whats-new/
