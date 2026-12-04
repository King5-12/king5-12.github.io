---
title: "Minitab 开源替代：DOE、MSA、SPC 与过程能力分析"
pubDatetime: 2026-10-21T16:33:28+08:00
description: "研究日期：2026-10-18。基准为 Minitab 专题研究。本报告比较统计分析工作流；生产采集、报警、审批和设备控制是另一个产品层。"
tags: ["comparison"]
---

# Minitab 开源替代：DOE、MSA、SPC 与过程能力分析

研究日期：2026-10-18。基准为 [Minitab 专题研究](../../research/minitab/README.md)。本报告比较统计分析工作流；生产采集、报警、审批和设备控制是另一个产品层。

## 结论摘要

本轮核查的候选中，**JASP Quality Control 是优先试用的桌面 GUI 替代**：同一模块已有 DOE、MSA、控制图和能力分析入口。其源码覆盖的范围明显超过“通用统计检验软件”，包括自定义生成元、裂区设计生成、CCD/BBD、响应优化、交叉及不可重复测量 MSA、非正态能力分析。[J0]、[J1]、[J2]、[J3]、[J4]

如果可以写 R，建议采用 **FrF2 / DoE.base / rsm + SixSigma + qcc**，按需求补 qcr、spc 等。它们能提供相当丰富的方法，但“组合包覆盖方法”不能等同于“已有 Minitab 式统一工作台”。数据整形、方法选择、诊断解释、环境锁定和报告需要团队承担。[R1]、[R2]、[R3]、[R4]

如果目标是嵌入自研平台或 Agent，Python 可采用 **pyDOE3 + 建模/优化库 + pyPETB** 作为部分组件。本次没有确认这一组合已经构成完整的四域替代；特别是 DOE 自动选型、复杂 MSA、SPC 规则和能力指标口径需要补齐并验证。[P1]、[P2]

本次完成固定源码与操作/方法资料核查，以及受限源码函数探针和独立数学示例；没有安装或运行 JASP、R 包及 Minitab，没有做软件间数值等价性、性能和生产可靠性验收。版本、直接实现、调用入口与验证限制见 [证据记录](evidence.md) 和 [验证记录](validation.md)。

## 1. 比较口径与候选范围

替代分三个层次：①工程师无需编程即可完成任务；②统计方法可用代码复现；③能嵌入企业系统。前两者与第三者的成本不同，不能只画“支持/不支持”勾选表。

| 候选 | 类别 / 角色 | 本次核查版本 | 许可元数据 | 定位 |
| --- | --- | --- | --- | --- |
| JASP Quality Control | JASP 应用的质量模块 | 模块 DESCRIPTION 0.97.1，固定源码快照 | GPL ≥2 | GUI 首选候选；宿主版本和模块版本需要分别确认 |
| FrF2 + DoE.base + rsm | R DOE 包组合 | FrF2 2.3-5、rsm 2.10.6；DoE.base 查 CRAN 文档 | GPL 系列，按实际包核对 | DOE 深度与脚本复现 |
| SixSigma | R 六西格玛工具包 | CRAN 0.11.1 | GPL ≥2 | 重点补 MSA，并提供能力与控制图工具 |
| qcc | R SPC 核心库 | CRAN 2.7；另读 GitHub 3.0 源码，分开评价 | GPL ≥2 | 控制图与正态能力分析 |
| pyDOE3 | Python DOE 库 | 固定 Git commit；非最新 PyPI 版本声明 | BSD-3-Clause | 生成设计矩阵及 DOE 工具 |
| pyPETB | Python 过程工程工具库 | 源码项目版本 1.0.4 | MIT | MSA 与基础正态过程能力 |

全部源码 commit 记录在 [snapshots.json](snapshots.json)。JASP 官方发布说明在查询时列出 0.98.8，但本次没有追踪该安装包与模块快照的一一绑定，不能用宿主版本代替源码快照。[W1]

“原生”表示在应用或包的公开入口已有实现；“组合”表示需要其他库或自编排；“待核实”不是不支持。主表的边界以本次版本、入口和源码检索为限。

## 2. 四域能力总览

| 路线 | DOE | MSA | SPC | 过程能力 | 与 Minitab 的主要差距 |
| --- | --- | --- | --- | --- | --- |
| **JASP Quality Control** | 原生 GUI：因子设计、CCD/BBD、分析及响应优化；复杂设计的分析误差结构需另验 | 原生 GUI：Type 1、Type 2/3、不可重复测量、线性、属性一致性等 | 原生 GUI：单值/子组、属性、时间加权、稀有事件、多变量入口 | 原生 GUI：组内/整体指标、置信区间、非正态分布与变换 | 高级方法逐项覆盖、实际安装版可用性、数值验收与企业交付流程需确认 [J0]、[J1]、[J2]、[J3]、[J4]、[J5]、[J6] |
| **R 专用包组合** | FrF2/DoE.base/rsm；PB、区组、裂区、响应曲面等可组合 | SixSigma 的交叉/嵌套 R&R；其他 MSA 另补 | qcc 为基础，qcr/spc/qicharts2 各有侧重 | qcc 正态基础；qcr 补非参数等方法；需显式分开估计口径 | 方法范围广，统一 UI、引导、跨包默认值和报告由使用者整合 [R1]、[R2]、[R3]、[R4]、[R5]、[R6] |
| **Python 组件组合** | pyDOE3 原生生成设计；建模、诊断和优化需其他库 | pyPETB 原生数值及属性 R&R、重复性工具；复杂设计待验 | 本轮 pyDOE3/pyPETB 范围未确认完整 SPC，需另选组件或开发 | pyPETB 有单侧/双侧、分批组内及整体计算；分布与区间覆盖有限 | 整合及统计验收工作最多；更适合作为平台研发组件 [P1]、[P2]、[P3] |

判断：工程师直接替换，先试 JASP；统计专家追求方法控制，优先 R 组合；平台研发再选 Python。没有证据支持任何一条路线在所有业务上无损替代 Minitab。

## 3. DOE：开源方法很丰富，设计与分析必须连起来

### 3.1 能力对照

| DOE 任务 | JASP | R：FrF2 / DoE.base / rsm | Python：pyDOE3 | 差异与实际影响 |
| --- | --- | --- | --- | --- |
| 全因子、分数因子 | GUI 入口调用 FrF2 和 DoE.base | 原生设计类及函数 | `fullfact`、`ff2n`、`fracfact` | 常规设计均有基础；Python 返回矩阵不等于形成分析项目 [J1]、[R1]、[P1] |
| 定制生成元与别名 | 可指定生成元、输出别名；已追到直接调用 | FrF2 有生成元、分辨率、`estimable`、别名分析 | 有手工生成元与别名工具；自动分辨率逻辑有本次快照限定的问题 | 不能只看“resolution”参数，需验证最终定义关系 [J1]、[R1]、[P1] |
| PB 筛选、正交表 | 本次现行菜单/因子分支未确认独立 PB 工作流；legacy 文件不能证明当前可用 | FrF2 有 `pb`；DoE.base 有正交表 | 有 `pbdesign`、Taguchi 工具 | 筛选路线应按具体设计核查，不能将有因子设计等同于所有筛选设计 [R1]、[W2] |
| 区组、中心点、随机化、重复 | GUI 和生成调用有相应选项，不同分支参数需复核 | FrF2 专门支持；有明确不允许的参数组合 | 多种函数及矩阵操作；试验元数据、随机化记录需编排 | 迁移要保留“运行顺序”和“标准顺序”的区别 [J1]、[R1] |
| 难改变因素、裂区 | 已确认**设计生成**调用 FrF2 的 `hard`；未验证分析能自动使用正确分层误差 | FrF2 提供生成；拟合需按设计配合正确误差项/混合模型 | 本次核心函数未确认同等完整的裂区工作流 | 能生成合法设计与能正确做推断是两项验收 [J1]、[J2]、[R1] |
| CCD / Box–Behnken | GUI 调用 `rsm::ccd` / `rsm::bbd` | rsm 原生，含编码、二次模型、典型分析、最陡路径 | 有 `ccdesign` / `bbdesign` | 常见响应曲面设计差距较小，分析整合差距更大 [J3]、[R2]、[P1] |
| 回归、ANOVA、残差与效应图 | 有分析模块；源码可见 `lm`、模型选择、效应及曲面图 | rsm 结合 R 建模；需组织诊断与结果 | 需要 statsmodels 等外部建模库，未在本轮实测 | 设计矩阵生成器不能独自代替 Minitab DOE [J2]、[R2] |
| 多响应优化 | 已有满意度、重要性和目标参数；连续变量经 L-BFGS-B、离散组合遍历 | 可配 desirability 和优化函数；rsm 本身不等于统一多响应工作台 | 需要将拟合模型、满意度和约束接起来 | JASP 不是“没有优化器”；但不能由存在优化器推断全局最优 [J2] |
| 混料、受约束最优设计、DSD 等 | 本次现行三个 DOE 菜单未确认全部覆盖 | 需要 mixexp、AlgDesign、daewr 等专门路线另行核查 | pyDOE3 有最优设计等扩展；不能把别的 fork 文档混入研究版本 | 不做空白格=不支持；专项需求须固定对应包/接口再验收 |

Minitab 基准在官方功能中覆盖筛选、全/分数因子、响应曲面、混料和 Taguchi；具体高级配置以其适用版本为准。这里没有把 Minitab 当成所有设计类型都自动正确的“真值机”，其结果同样需要对齐设定。[M1]

### 3.2 实际发现的 pyDOE3 快照风险

在本次 `relf/pyDOE3` 固定 commit 中，抽取原有 `fracfact_by_res` 和 `_n_fac_at_res` 两个函数，仅把最后的矩阵生成调用替换为返回生成元字符串，输入“9 个因素、分辨率 V”，得到：

```text
a b c d e abcd abce abde acde
```

独立穷举定义关系后，最短字长为 4，即分辨率 IV；例如 `BCHI`。这意味着该源码版本的自动选择在此案例中未兑现 V 的要求。[P1] 复现见 [probe.py](probe.py) 与 [结果](probe-results.json)。

验证范围只到生成元选择和组合结构，没有执行 numpy/scipy 或完整 pyDOE3 矩阵生成器。另一个项目 `pydoe/pydoe` 的当前 changelog 明确记录了相应分辨率逻辑修复，表明不能将旧 fork 的问题推广到所有 PyDOE 版本；采用时必须锁定实际包名、仓库、版本及对应测试。[W3]

## 4. MSA：JASP 更接近完整工作台，脚本库需区分设计

| MSA 任务 | JASP | SixSigma | pyPETB | 与 Minitab 的差距 / 核查点 |
| --- | --- | --- | --- | --- |
| Type 1 量具能力 | 有独立 GUI 与计算路径 | 本轮重点核查 `ss.rr`，Type 1 全部指标未核实 | `Repeatability` 工具存在；不能直接认定与 Type 1 全口径一致 | Cg/Cgk、偏倚检验及公差参数需逐项比较 [J0]、[P2] |
| 交叉 Gage R&R | ANOVA / 范围法入口、交互项及方差/研究变差报告 | `ss.rr(method="crossed")`，可设交互项去除阈值与误差项 | `RnRNumeric` → `RnRSolve` → 表/报告 | 三者都能支撑基础任务，需对齐模型、交互项和方差分量处理 [J4]、[R3]、[P2] |
| 嵌套 / 不可重复测量 | 独立不可重复测量入口 | `ss.rr(method="nested")` 有直接实现 | 文档有 Nested 章节，但仅凭标题不能确认与嵌套方差模型等价，本轮不算已验收 | 破坏性测量不能直接套交叉模型 [J0]、[R3] |
| 线性与偏倚 | 独立线性研究及 Type 1 路径 | 需要其他方法或包，未确认统一入口 | 主要读取 R&R/Repeatability；线性研究未确认 | 完整 MSA 不能缩写为“支持 R&R” [J0] |
| 属性一致性 | GUI 有独立分析 | 本轮未确认 `ss.rr` 覆盖属性一致性 | `RnRAttribute` 有一致率及参考值比较 | 百分比一致率不等于已具备所有 Kappa、区间和检验输出 [J0]、[P2] |
| 不平衡数据、复杂随机效应 | 本次未验证完整覆盖 | 函数做平衡/重复次数检查；不能据此认定任意缺失模式可用 | 默认做重复次数检查，绕过开关不等于正确的不平衡估计 | 缺测、多量具、多因素交互、REML 等应单独验收 [R3]、[P2] |
| %Contribution、%Study Var、%Tolerance、ndc | 核对到方差分量及研究变差输出 | 返回 `varComp`、`studyVar`、`ncat` | 有方差表、SD 表及报告 | 不同分母不是同一指标；不能只比较报告上某个百分比 |

建议用同一套“10 个零件 × 3 名操作员 × 3 次重复”数据复核：完整/简化 ANOVA、每个方差分量、总 R&R、三类百分比、ndc，以及交互项显著与不显著两个分支。Minitab 的官方例子可作一组可追溯基准，但不是唯一正确口径。[M2]

JASP 官网发表的迁移案例报告过一组 MSA 与 Minitab 结果相同。这是有利的示例证据，不是本次独立复现，也不保证其他数据、选项和版本全部等价。[W4]

## 5. SPC：核心图表可替代，生产监测系统要另建

| SPC 要求 | JASP | R 路线 | Python 路线 / 差距 |
| --- | --- | --- | --- |
| I–MR、Xbar–R / S | 原生 GUI，支持子组、阶段及参数配置 | qcc 原生；可对接自己的数据和脚本 | 本次 pyPETB/pyDOE3 没有完成 SPC 库选型；需要独立组件 |
| p/np/c/u、Laney 修正 | 属性图代码含常见图及 Laney p′/u′ | qcc 2.7 含 p/np/c/u；Laney 等应另核查包 | 不把 pandas 画线当作控制图分析 |
| EWMA / CUSUM | 有时间加权入口，直接调用公共图表逻辑 | qcc 提供；`spc` 可补 ARL 等设计与性能计算 | 需实现/接入状态、初始化和参数校验 |
| 稀有事件、多变量图 | 有独立菜单；多变量路径可见 qcc 调用 | qcc 的多变量；qcr 补 MEWMA/MCUSUM、深度/函数型图；qicharts2 含 G/T 等 | 专项图种要按需求选库，不能只看“SPC”标签 |
| Nelson / Western Electric 等规则 | 有规则计算与表输出；不同图种规则适用范围需核对 | qcc 2.7 默认规则比完整 8 条 Nelson 集合窄；可以扩展或配 Rspc | 要比较逐点报警而非只看图是否相似 |
| Phase I 建模 / Phase II 监控 | 代码有训练阶段、阶段及 Phase II 相关路径 | qcc 可用基线和 `newdata` 等组织监控 | 需锁定基线版本，避免每批重算把异常“吸收” |
| 在线采集、告警、响应与回写 | 本次未验证 JASP 是生产采集/告警平台 | 统计包只承担部分逻辑，外围系统需建设 | 适合自研接入，但需处理重复/迟到数据、持久化、权限和响应流程 |

依据：[J0]、[J5]、[R9]、[R5]、[R6]、[W11]。表中 Python 系统要求属于实现建议，不是某个库已经具备的功能。

这里应对标 Minitab Statistical Software 的分析能力；若对标其 Real-Time SPC / Connect，则是数据连接、站点、观测流入和报警等更大范围。不能把 R 能画控制图表述为已经替代该生产系统。[M3]

## 6. 过程能力：最大的隐藏差距是“同名不同口径”

| 分析要求 | JASP | qcc / R 组合 | pyPETB | 迁移重点 |
| --- | --- | --- | --- | --- |
| 正态 Cp/Cpk 与 Pp/Ppk | 当前源码明确分开组内与整体表 | qcc 2.7 原生 capability 接口主要为 C 系列；GitHub 3.0 已扩展 P 系列，不能混用版本说明 | 分批长期报告分别用 pooled 组内与整体 SD；短期报告用该输入集样本 SD | 先确认 σ 来自哪里，再对齐名字 [J6]、[R4]、[R7]、[P3] |
| 组内估计 | Rbar/Sbar/pooled、偏差校正等配置可见 | qcc 图对象携带 σ，capability 接收/复用；用户须正确设置 | 可按 Batch 合并组内方差；未核实具备相同估计方法菜单 | 分组、批次、移动极差跨度、校正均可能改变数值 |
| 单侧规格、目标值 | 有界限及目标等选项 | qcc 有相关输入；指标可用性需逐项核对 | 有单侧及双侧规格分支 | 缺一个规格时 Cp 的显示和 Cpk 的定义要明确 |
| 指标置信区间 | Cp/Cpk/Pp/Ppk/Cpm 区间选项及计算可见 | qcc 2.7 提供 C 系列区间；自由度与公式需对齐 | 本次核心报告未确认同等区间集合 | 同一点估计不代表区间相同 |
| 非正态分布与变换 | 多个分布、Box–Cox、Johnson/Yeo–Johnson 等，取决于分析模式 | qcc 2.7 核心 capability 使用正态尾概率；非正态需另配方法 | 有正态性检查和基础报告，未确认同等非正态拟合流程 | 做正态性检验不等于有非正态能力分析 |
| 非参数能力 | 本次当前菜单/核心能力路径未确认独立等价项 | qcr 文档有 `qcs.cpn` 等；须对齐定义和分位数 | 本次未确认 | 有非参数指标也不自动等于 Minitab 非参数算法 |
| 规格之外比例 / PPM | 当前源码可计算/呈现不同分析的结果 | qcc 2.7 有正态预测与观测比例；其他分布另配 | 报告范围应以具体版本输出核验 | 观测不良率与分布外推不良率要分开 |

[J6]、[R4]、[R7]、[P3] 是源码核对；qcr 非参数项来自官方包手册，本轮未审计其实现。[W5]

### 一个迁移时很容易漏掉的问题

`SixSigma::ss.ca.cpk(x, ...)` 在本次 CRAN 源码中直接计算 `sd(x)`，没有合理子组参数。若把跨批次原始数据直接传进去，它不会自动得到 Minitab 那种“组内估计 Cpk”；不是公式能运行就算迁移完成。[R8]

独立教学例：两组数据分别为 `[9.0, 9.2, 9.4]` 和 `[10.6, 10.8, 11.0]`，规格为 8.5–11.5。整体标准差约 0.8944，pooled 组内标准差为 0.2；相同均值下，用组内 σ 得 Cpk=2.5，用整体 σ 得指标≈0.5590。差距来自统计估计对象，不是末位浮点误差。[独立核算结果](probe-results.json)

这个小样本仅展示口径差异，不是有效的工艺能力研究，也没有在 R 或 Minitab 中执行。迁移验收应至少固定：分组规则、σ 估计器、偏差校正、自由度、置信水平、单侧规格、变换、缺失值及稳定性条件。

## 7. 架构、成本及维护差异

为保持比较粒度一致，以下用组件/调用表表达结构；关系本身可直接由源码核对，不另画重复的装饰图。

| 维度 | JASP | R 专用包组合 | Python 组件组合 |
| --- | --- | --- | --- |
| 入口 | Qt/QML 分析项 → R wrapper → R 分析函数 | R 脚本调用 FrF2/rsm、SixSigma、qcc 等 | Python 调用设计/测量/能力类及外部建模库 |
| 核心对象 | 选项、数据集、设计、拟合模型、JASP 表/图 | `design`、`rsm/lm`、R&R 返回列表、`qcc` 对象 | 设计矩阵、DataFrame、模型对象、Figure |
| 控制与状态 | 宿主管理分析配置和结果依赖；某些 DOE 工作流需导出/导入数据 | 使用者显式编排、保留种子、输入与模型 | 使用者显式编排；服务化时自建输入校验与持久化 |
| 方法层 | 调用 FrF2、DoE.base、rsm、qcc，也有模块自有算法 | 能直接暴露底层参数，覆盖面由所选包决定 | 库间拼装，需要维护一致的统计约定 |
| 输出与失败 | GUI 表/图、输入错误、分析依赖；错误提示不等于统计前提全部满足 | 返回对象、绘图、异常；自己组织报告和业务结论 | pyPETB 部分方法返回 DataFrame，能力报告主要返回 Figure；服务结果应另建结构化契约 |
| 扩展成本 | 最低代码门槛；新方法受模块和宿主接口影响 | 可接报告/应用/服务，但需维护 R 环境 | 便于进入 Python 后端；统计完整性与验收工作仍在 |

JASP 的 DOE 已追踪到 `Description.qml → doeFactorialWrapper.R → doeFactorial.R → FrF2/DoE.base`；MSA、SPC、能力分析同样核对入口和实现。R 包核对函数与示例/测试，Python 核对公开类/函数、内部计算与 notebook。[证据导航](evidence.md)

成熟度和风险须按包看：

- qcc 的 CRAN 页面本次显示 2.7，GitHub 源码却已是 3.0，依赖与接口有变化；“多年没发 CRAN”不能自动推出项目停止维护。[W6]、[R7]
- SixSigma 有 R&R 数值测试源码，但本次未执行；其 CRAN 版本和作者仓库开发版本分开记录。[R3]
- 老 `qualityTools` 已于 2021-02-23 被 CRAN 归档，不宜未经维护评估就作为新系统默认依赖。`r6qualitytools` 是可继续考察的重构路线，其手册覆盖 DOE、R&R 等；本轮仅做文档筛选，没有给予与主候选相同的实现验收结论。[W7]、[W8]
- PyPI 的 pyPETB 当前列出 1.0.4，但官方文档页仍显示 1.0.0，采用时以锁定源码/发行包为准。[W9]

许可表是源码元数据记录，不是对特定分发架构的法律判断。自研时应按实际依赖和分发方式核对许可证；开源省去部分软件费用，不能据此推断总成本最低。

## 8. 场景选择与迁移验收

| 场景 / 约束 | 推荐先验证 | 决定性理由 | 必须补齐 |
| --- | --- | --- | --- |
| 工程师需要四类任务，尽量保持点选操作 | **JASP Quality Control** | 覆盖最集中的 GUI 候选，已有统计诊断和结果呈现 | 用实际安装包复跑现有分析；确认报表及高级方法 |
| DOE 是核心，团队有统计与 R 能力 | **FrF2 + DoE.base + rsm**；可看 RcmdrPlugin.DoE | 对生成元、混杂、区组与响应曲面有直接控制；R Commander 可补 GUI [W10] | 设计类别、误差结构、模型层级、优化与确认试验 |
| 主要做 SPC 和能力报告，需要批量复现 | **qcc + 按需 qcr / spc** | 可脚本化，方法与参数透明 | 固定基线、规则、σ 和区间口径；版本锁定 |
| 主要做 R&R 教学或脚本报告 | **JASP 或 SixSigma** | 一个偏 GUI，一个偏透明脚本 | crossed/nested、交互项阈值、不平衡模式、属性分析 |
| 已有 Python 平台，想接统计工具给 Agent | **pyDOE3/所选 PyDOE 分支 + 建模库 + pyPETB 的验证子集** | 易接现有代码和 DataFrame | 不直接相信自动分辨率；补 SPC 和统一输出、错误及诊断契约 |
| 在线生产 SPC，要求告警与处置闭环 | 统计包 + 自研/既有生产平台 | 方法可复用，应用层需另建 | 数据采集、时序和重复控制、权限、监控状态及审计 |
| 复杂裂区、缺测 MSA、特殊分布且需立即交付 | 暂保留现有 Minitab 路线，同时专项 PoC | 通用覆盖表不足以证明关键分支正确 | 逐个模型与口径对齐后再迁移 |

建议验收四组共同任务：

1. **DOE**：32 次分数因子试验，核对定义关系、别名、区组和随机运行顺序；再用 CCD 做模型、残差、预测区间和多响应优化。裂区单独验证正确误差项。
2. **MSA**：相同 crossed 数据跑交互项保留与去除；再用 nested 和缺测反例。比较完整 ANOVA、方差分量、三类百分比及 ndc。
3. **SPC**：一组稳定基线加均值漂移，比较逐点中心/界限和规则报警，确认 Phase II 不重估基线。
4. **能力**：一组有批次漂移的正常数据和一组非正常分布数据；分别核对组内/整体估计、单侧规格、区间、尾概率与变换。

数值容差应按指标和公式预先设置；选项不同的输出先解释定义，不能机械要求一致。达到约定验收后，才可以说“替代这条业务路径”，而不是一次跑通就宣布替代整个 Minitab。

## 验证与未决问题

已做：8 份源码快照（含 qcc 开发版对照）、四域直接实现及入口核对、pyDOE3 受限函数探针、标准差口径独立核算。未做：完整软件安装、R 数值执行、JASP 桌面操作、Minitab 对照、用户真实数据及生产部署。详细记录见 [validation.md](validation.md)。

最影响最终选择的未知项是：真实业务需要哪些高级设计/测量模型；是否能接受 R/Python 编程；客户是否指定报告形式与统计口径。当前建议按“JASP 先覆盖日常分析，R 处理专家级补充；平台化另做组件验收”的组合路径推进。

## 来源与固定源码

直接实现、调用入口与完整 commit 见 [源码导航](evidence.md)；主要项目入口如下。所有动态页面于 2026-10-18 查询。

- [JASP Quality Control 模块][J0] · [JASP 发布说明][W1]
- [FrF2 设计实现][R1] · [DoE.base][W2] · [rsm 实现][R2] · [R Commander DOE 插件][W10]
- [SixSigma R&R][R3] · [qcc 2.7][W6] · [qcr][R5] · [qicharts2][R6] · [spc][W11]
- [pyDOE3 因子设计源码][P1] · [pyPETB][W9] · [另一 PyDOE 分支的更新记录][W3]
- [qualityTools 归档说明][W7] · [r6qualitytools 手册][W8]

[J0]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/inst/Description.qml
[J1]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/doeFactorial.R
[J2]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/doeAnalysis.R
[J3]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/doeResponseSurfaceMethodology.R
[J4]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/msaGaugeRR.R
[J5]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/commonQualityControl.R
[J6]: https://github.com/jasp-stats/jaspQualityControl/blob/25fa23bda3f29cc90dc05bb6adf99c653a481c77/R/processCapabilityStudies.R
[R1]: https://github.com/cran/FrF2/blob/3e4ee44e02dbb8a8ae75cb0585eb22949e9b8c25/R/FrF2.R
[R2]: https://github.com/cran/rsm/blob/d6a6dd1318674dce12bf164f23fa0c67dc75034c/R/rsm.R
[R3]: https://github.com/cran/SixSigma/blob/29eacccb57b0ce7440b5abbf786c8259da6ba02a/R/ss.rr.R
[R4]: https://github.com/cran/qcc/blob/11b6ecef027c315ed547e4749949ee3a7eed502c/R/capability.R
[R5]: https://cran.r-project.org/package=qcr
[R6]: https://cran.r-project.org/package=qicharts2
[R7]: https://github.com/luca-scr/qcc/blob/e09918a0a02f4ff95859135943f8211a048e35a0/R/capability.R
[R9]: https://github.com/cran/qcc/blob/11b6ecef027c315ed547e4749949ee3a7eed502c/R/qcc.R
[R8]: https://github.com/cran/SixSigma/blob/29eacccb57b0ce7440b5abbf786c8259da6ba02a/R/ss.ca.R
[P1]: https://github.com/relf/pyDOE3/blob/b4f56a5b261c7508a0d661af0b0a894eb75955e4/pyDOE3/doe_factorial.py
[P2]: https://github.com/jgherruzo/pyPETB/blob/6b2ba4367e0a0b54eb743394ea83329613bb396c/src/pypetb/RnR.py
[P3]: https://github.com/jgherruzo/pyPETB/blob/6b2ba4367e0a0b54eb743394ea83329613bb396c/src/pypetb/Capability.py
[W1]: https://jasp-stats.org/release-notes/
[W2]: https://cran.r-project.org/package=DoE.base
[W3]: https://pydoe.github.io/pydoe/changelog/
[W4]: https://jasp-stats.org/2025/06/18/cost-effective-six-sigma-switching-from-minitab-to-jasp/
[W5]: https://cran.r-project.org/web/packages/qcr/refman/qcr.html
[W6]: https://cran.r-project.org/package=qcc
[W7]: https://cran.r-project.org/package=qualityTools
[W8]: https://cran.r-project.org/web/packages/r6qualitytools/refman/r6qualitytools.html
[W9]: https://pypi.org/project/pypetb/
[W11]: https://cran.r-project.org/package=spc
[W10]: https://cran.r-project.org/package=RcmdrPlugin.DoE
[M1]: https://www.minitab.com/en-us/products/minitab/
[M2]: https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/measurement-system-analysis/how-to/gage-study/crossed-gage-r-r-study/before-you-start/example/
[M3]: https://support.minitab.com/en-us/real-time-spc/api-access/the-real-time-spc-api/
