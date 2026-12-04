---
title: "数据本体与 RDF、RDFS、OWL、SHACL 深入调研"
pubDatetime: 2026-10-28T17:06:15+08:00
description: "研究日期：2026-10-28。范围：知识表示中的领域本体、W3C 语义网标准、企业数据与 Agent 场景，以及本地可复现的语义示例。"
tags: ["research"]
---

# 数据本体与 RDF、RDFS、OWL、SHACL 深入调研

研究日期：2026-10-28。范围：知识表示中的领域本体、W3C 语义网标准、企业数据与 Agent 场景，以及本地可复现的语义示例。

## 先看结论

数据本体是对一个领域的概念、关系及其含义所作的显式建模，让人和系统共享同一套业务理解。RDF、OWL、SHACL 分别承担不同职责：**表达事实、定义可推理语义、检查交付数据**；它们通常互补，可以按需组合。

| 对象 | 主要回答的问题 | 合同例子 | 直接产物 |
| --- | --- | --- | --- |
| 领域本体 Ontology | 我们谈论哪些事物，它们之间的关系意味着什么？ | 销售合同是一种合同；合同关联签约组织 | 业务概念、关系与公理的模型 |
| RDF | 如何用统一结构表达事实？ | C001 的签约方是 Acme | 由三元组组成的图 |
| RDFS | 如何描述基础类别与属性层级？ | 销售合同属于合同的子类 | 基础词汇和类型推理依据 |
| OWL | 在形式语义下还能推出什么？哪些描述互相矛盾？ | 签约方关系与其逆关系；互斥类别 | 本体公理；由推理器产生蕴含或一致性判断 |
| SHACL | 这份数据在指定范围内是否满足契约？ | 必须提供合同编号、签约方及合法金额 | 校验报告、问题节点和路径 |
| SPARQL | 如何查出图中的答案？ | 查询全部合同及其签约方 | 查询结果 |

最容易踩的坑：OWL 的存在性约束通常不能代替必填校验，`rdfs:domain/range` 通常参与类型推理，`owl:sameAs` 是严格身份等同；SHACL 的“通过”也必须连同目标覆盖范围、图版本和推理配置一起理解。后文区分规范语义、实测和工程建议。

完整资料入口见[一手来源](#一手来源)，[9 项语义验证](validation.md)和[概念架构图](assets/semantic-stack.html)。本次是概念与标准专题，不是某一个开源产品的完整源码审计；上游 commit、部署、性能和商业许可比较不适用。示例依赖版本另行固定。

后续深入：[完整合同管理示例：本体 → RDF → SHACL → OWL → 查询](contract-walkthrough.md)，附 13 项实际验证与可运行代码；[与现有两套知识图谱的源码对照](current-knowledge-graphs.md)，分别核对 Knowledge-Base 与 IM Production GraphRAG / Ontology 的本地固定快照，不代表线上行为。

## 1. 数据本体到底是什么

### 1.1 从跨系统的业务理解出发

假设 CRM 有 `customer`，ERP 有 `sold_to_party`，合同系统有 `counterparty`。这些字段是否指同一种角色？同一个法律实体能否同时是买方、供货方？合同文本中出现的组织名称，是签约主体还是仅被提及的关联公司？

光把数据汇入一个库，并不能决定上述含义。本体把这些概念、关系和领域假设表达出来，作为映射、查询和推理的共同依据。它的价值取决于业务定义是否准确，以及源数据是否被正确映射。参见 Stanford 的 [Ontology Development 101](https://protege.stanford.edu/publications/ontology_development/ontology101.pdf)，该文是概念建模资料，不能用作当前标准版本依据。

可以把一个实用本体拆成以下内容：

| 内容 | 含义 | 例子 |
| --- | --- | --- |
| 类 Class | 一类事物 | `Contract`、`Organization`、`Obligation` |
| 个体 Individual | 具体对象 | 合同 `C001`、组织 `Acme` |
| 对象属性 Object property | 对象之间的关系 | `C001 hasParty Acme` |
| 数据属性 Data property | 对象与数值、日期、字符串的关系 | `C001 contractId "C001"` |
| 公理 Axiom | 对概念和关系含义的正式陈述 | `SalesContract subClassOf Contract` |
| 标注 Annotation | 帮助理解和治理的说明 | 中文名称、定义、版本说明 |

“本体”不意味着必须使用完整 OWL。业务术语表、SKOS 概念体系、RDFS 轻量模型到 OWL 形式本体，可以满足不同程度的语义需求。需要先决定问题，再选表达能力。

### 1.2 与几个相近概念的关系

以下为本报告采用的工程区分，不声称行业术语只有一种定义。

| 概念 | 主要关注点 | 与本体的关系 |
| --- | --- | --- |
| 术语表 | 一个词指什么 | 提供定义；未必有可计算的关系 |
| 分类体系 Taxonomy | 上下级分类 | 可以是本体的一部分；也可仅用 SKOS 表达 |
| 数据库 Schema | 表、字段、关系及存储约束 | 与本体有概念重叠；物理结构与共享语义的关注点不同 |
| JSON Schema / Pydantic | 某种输入或输出结构是否合法 | 与 SHACL 的校验目的有可比性；校验对象和语义不同 |
| 知识图谱 | 以图组织实体、关系和事实 | 可以采用本体，也可能只有较弱、隐含的类型体系 |
| RDF | 标准化图数据模型 | 本体和实例事实都能用 RDF 表达 |
| 属性图 | 另一类图数据模型，常有边属性 | 可以承载领域模型；采用图数据库并不自动获得 OWL 语义 |

RDF 不要求事实公开发布在互联网，也不要求某个指定数据库。关系数据库可以映射为 RDF 视图，不必先迁移全部存储：[R2RML](https://www.w3.org/TR/2012/REC-r2rml-20120927/) 明确允许虚拟 SPARQL 入口或 RDF 导出等实现方式。

## 2. RDF：统一表达事实的数据模型

RDF 全称 **Resource Description Framework，资源描述框架**。本文基础例子采用 RDF 1.1：一个 RDF 图是若干“主语—谓语—宾语”三元组的集合。主语是 IRI 或空白节点，谓语是 IRI，宾语还可以是字面量。依据：[RDF 1.1 Concepts](https://www.w3.org/TR/2014/REC-rdf11-concepts-20140225/)。

```turtle
@prefix ex: <https://example.org/contracts/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:C001 a ex:SalesContract ;
    ex:contractId "C001" ;
    ex:hasParty ex:Acme ;
    ex:amount "1000000"^^xsd:decimal .

ex:Acme a ex:Organization .
```

这段文本表达五个事实；`a` 是 `rdf:type` 的简写，分号复用主语。`ex:C001` 是完整 IRI 的缩写，`ex:Acme` 指一个对象，`"C001"` 是字符串，带 `xsd:decimal` 的金额是有类型的字面量。上述书写方式叫 [Turtle](https://www.w3.org/TR/2014/REC-turtle-20140225/)，`.ttl` 是常见文件扩展名。

需要特别注意：

- 前缀名可以换，最终展开后的 IRI 决定标识；IRI 相同有利于合并，不同 IRI 不会因为名字相似就自动对齐。
- RDF 图是集合。重复加入同一三元组不会表示“两次事件”；重复事件应有各自的身份或事件节点。
- 空白节点用于未直接命名的资源，不应被理解为 SQL 的 `NULL`，其局部标签也不适合作为跨文档的稳定业务编号。
- RDF Dataset 包含默认图和命名图，便于组织来源或版本；图名本身不自动保证来源可信、租户隔离或访问控制。

RDF 是抽象模型，Turtle、RDF/XML 和 JSON-LD 是不同的表达或交换方式。普通 JSON 不会仅因含有 `id` 字段就成为 RDF；[JSON-LD 1.1](https://www.w3.org/TR/2020/REC-json-ld11-20200716/) 提供语境、IRI 和相应的转换规则。

**收益与代价（分析）：**统一标识和三元组结构有利于连接异构事实，但同名异物、同物异名、关系方向、数据来源及版本仍需要治理。把 JSON 转成三元组，只完成了结构转换的一部分。

## 3. RDFS：RDF 与 OWL 之间的重要一层

RDFS 即 RDF Schema，提供类、子类、子属性、domain、range、label 等基础建模词汇。

```turtle
ex:SalesContract rdfs:subClassOf ex:Contract .
ex:hasParty rdfs:domain ex:Contract ;
            rdfs:range ex:Organization .
```

根据 RDFS 语义，可以从 `C001 a SalesContract` 推出 `C001 a Contract`；从 `X hasParty Y` 推出 `X a Contract` 和 `Y a Organization`。[RDFS 1.1](https://www.w3.org/TR/2014/REC-rdf-schema-20140225/) 定义相关词汇，[RDF Semantics](https://www.w3.org/TR/2014/REC-rdf11-mt-20140225/) 定义其推理含义。

这解释了一个常见误解：`range Organization` 在标准推理中不意味着“接到未声明为 Organization 的对象就拒绝写入”。它可以补出类型。多个 domain/range 声明也通常累积成立，不能直觉地理解为几个可选类型。

本地示例实际验证了上述类型补全。要检查提交者是否提供了符合要求的组织信息，应另外设计 SHACL 或应用校验，并明确是否允许用推理补全。

## 4. OWL：带形式语义的本体语言

OWL 全称 **Web Ontology Language，Web 本体语言**。OWL 2 提供比 RDFS 更丰富的类表达式和关系公理。文件中的声明需要由支持相应语义的推理器处理，才能得到推导结果。[OWL 2 Overview](https://www.w3.org/TR/2012/REC-owl2-overview-20121211/) 介绍语法、语义和各 profile 的位置。

### 4.1 它能表达哪些事情

| 构造 | 含义 | 合同领域的说明 |
| --- | --- | --- |
| `rdfs:subClassOf` | 子类 | 销售合同是一种合同 |
| `owl:equivalentClass` | 类扩展相同 | 一个类与某个交集、存在性等定义等价 |
| `owl:disjointWith` | 两类不共享实例 | 仅当业务上确实互斥才声明 |
| `owl:inverseOf` | 逆关系 | `hasParty` 与 `partyOf` |
| `owl:TransitiveProperty` | 传递关系 | 若某种包含关系确实传递，A 到 B、B 到 C 可推出 A 到 C |
| `owl:FunctionalProperty` | 每个主体至多关联一个对象值 | 两个对象标识可能因此被推出同一身份 |
| `owl:someValuesFrom` | 至少存在一个属于某类的关系对象 | 每份合同至少存在一个组织签约方 |
| `owl:allValuesFrom` | 已有关联对象都属于某类 | 本身不保证至少有一个对象 |
| cardinality 类限制 | 关联对象的数量约束 | 与数据缺失检查有不同语义 |

这些是语言表达示意，不能全部套入任意 profile；特别是传递属性与基数限制的组合受 OWL 2 DL 全局限制影响。依据：[OWL 2 Structural Specification](https://www.w3.org/TR/2012/REC-owl2-syntax-20121211/)。

### 4.2 开放世界：没有记录，不代表事实为假

例如：

```turtle
ex:Contract rdfs:subClassOf [
    a owl:Restriction ;
    owl:onProperty ex:hasParty ;
    owl:someValuesFrom ex:Organization
] .
ex:C001 a ex:Contract .
```

这里表达“每份合同存在组织签约方”。即使当前 RDF 图没有写出 C001 的签约方，也不一定造成 OWL 不一致：满足公理的解释中可以存在一个尚未命名、尚未显式记录的签约方。这既不保证推理器替你生成业务记录，也不保证返回其名称。依据：[OWL 2 Primer 的数据库与开放世界讨论](https://www.w3.org/TR/2012/REC-owl2-primer-20121211/)。

因此必须区分两个问题：

1. 这些已知事实和公理是否存在共同满足的解释？——一致性问题。
2. 当前这份交付数据是否真的提供了签约方？——完整性校验问题。

### 4.3 不采用唯一名称假设

不同 IRI 不一定代表不同真实对象。在对象属性为 functional，且 `C001 p A` 与 `C001 p B` 同时成立时，可以推出 A 和 B 指同一个对象；如果还明确断言 A 与 B 不同，则可能导致不一致。数据属性还受字面量所表示的实际值约束，不能把两个不同数字随意合并。

`owl:sameAs` 应用于严格同一身份，不能用来表达“名称相似”“有业务关联”“这两份记录可能匹配”。此处是 [OWL Direct Semantics](https://www.w3.org/TR/2012/REC-owl2-direct-semantics-20121211/) 下的身份与属性语义；本地 OWL-RL 示例实际验证了 functional 导出 `sameAs` 的正向情形，没有测试完整 OWL 2 DL 的不一致诊断。

### 4.4 OWL 不只一种推理范围

| 范围 | 设计取向 | 选择时应关注 |
| --- | --- | --- |
| OWL 2 EL | 适合大量类、属性的某些本体推理任务 | 是否需要超出 EL 的构造 |
| OWL 2 QL | 面向大量实例上的查询，支持查询重写思路 | 映射、查询类型与可表达范围 |
| OWL 2 RL | 可用规则方式实现的推理 | 规则覆盖、闭包大小和更新成本 |
| OWL 2 DL | 更丰富的描述逻辑表达，在语法限制下可判定 | 推理器兼容性、复杂度、建模成本 |
| OWL 2 Full / RDF-Based 语义 | 更灵活的 RDF 式建模 | 一般情形不能期待完整可判定推理 |

前三者互不构成简单的“低中高”版本关系。规范中的复杂度结论带有特定任务与数据/本体规模口径，不能直接变成某数据库的延迟承诺。来源：[OWL 2 Profiles](https://www.w3.org/TR/2012/REC-owl2-profiles-20121211/) 与 [OWL RDF-Based Semantics](https://www.w3.org/TR/2012/REC-owl2-rdf-based-semantics-20121211/)。

## 5. SHACL：对一份 RDF 图执行数据契约校验

SHACL 全称 **Shapes Constraint Language，形状约束语言**。这里的 shape 可以理解为施加到节点及其属性路径上的条件。输入通常是 data graph 与 shapes graph，输出是 RDF 格式的 validation report。依据：[SHACL 2017 Recommendation](https://www.w3.org/TR/2017/REC-shacl-20170720/)。

### 5.1 用同一份合同说明

```turtle
ex:ContractShape a sh:NodeShape ;
    sh:targetClass ex:Contract ;
    sh:property [
        sh:path ex:contractId ;
        sh:minCount 1 ; sh:maxCount 1 ;
        sh:datatype xsd:string
    ] ;
    sh:property [
        sh:path ex:hasParty ;
        sh:minCount 1 ;
        sh:class ex:Organization
    ] .
```

这段省略了 prefix，完整可运行文件见 [shapes.ttl](examples/shapes.ttl)。它选择合同实例，检查编号恰好一个且为字符串，并要求至少一个符合组织类条件的签约方。与 OWL 存在性公理不同，缺少 `hasParty` 值会产生 `MinCountConstraintComponent` 结果。

SHACL 常见约束包括数量、类型、值范围、正则、允许值集合、路径及逻辑组合。跨节点的特殊业务检查可以使用 SHACL-SPARQL，但只支持 SHACL Core 的实现不必支持这一扩展。SHACL-AF 的 rules 等高级特性也不能与 2017 Core 的保证混为一谈；[SHACL-AF](https://www.w3.org/TR/shacl-af/) 该文档是 Working Group Note，而非同等级的 Recommendation。

### 5.2 “闭合”要分两个层面

一是根据当前校验图，判断指定路径是否有足够的值；二是 `sh:closed true` 拒绝未列出的谓语。后者需要显式启用，不能把所有 SHACL shape 默认理解为只接受白名单字段。闭合节点还可能需要通过 `sh:ignoredProperties (rdf:type)` 放行类型声明。

SHACL 按 RDF 节点和值集合计数，不会默认把不同 IRI 按 OWL `sameAs` 合并后计数。本次示例中，即使已推导出 `A sameAs B`，两个对象值仍触发 `sh:maxCount 1`。业务唯一编号也不能仅靠这个 maxCount 保证：它限制单个节点该路径的值数，跨节点编号去重需单独设计查询、约束和写入机制。

### 5.3 “校验通过”仍有三项前提

1. **目标覆盖正确。** `sh:targetClass Contract` 不会自动认出所有“业务上应该是合同”的未分类记录。本次无目标节点示例返回 `conforms=true`，不能因此认定所有输入都已检查。
2. **推理设置明确。** SHACL 不要求完整 RDFS 推理，但类目标和 `sh:class` 有规定的类型/子类处理；“未启用全量推理”不等于完全忽略子类关系。[规范 §1.5](https://www.w3.org/TR/2017/REC-shacl-20170720/#entailment) 允许处理蕴含，但不能默认所有引擎都支持全部 entailment regimes。
3. **报告被应用消费。** 校验器生成报告不等于数据库自动拒绝事务，也不等于系统自动补值或修复。应用需要决定何时阻断、谁修复、修复后如何复验。

错误 shape、校验执行失败与数据不符合 shape，是不同状态；应分别处理，不能全部计为“数据质量不通过”。

## 6. 把三者放到同一条链路看

```mermaid
flowchart LR
    D[RDF 原始事实] --> V[SHACL 校验]
    S[SHACL 数据契约] --> V
    V -->|报告| R[校验报告]
    V -->|通过后按需处理| I[可选 RDFS / OWL 推理]
    O[RDFS / OWL 本体] -.-> I
    I --> Q[SPARQL 查询与应用]
```

[HTML 概念架构图](assets/semantic-stack.html) 与上图表达同一组关系。这是一种工程组织方式，标准没有规定所有系统必须按此串行运行。需要检验推导结果时，可以再增加一组针对推导图的 shapes。

从输入到输出的代表性路径：

1. 将源数据映射为稳定 IRI 与带类型字面量，保留来源。
2. 选择正确的校验对象范围，使用固定版本 shapes 检查原始数据。
3. 若当前任务需要，结合固定版本本体执行推理，保留原始与推导事实的边界。
4. 必要时校验扩展后的图；把补全成功与原始交付完整性分开报告。
5. 用 SPARQL 查询事实图或明确配置的语义视图，为应用提供结果。

顺序会影响结果。例如 `hasParty` 的 range 声明为 Organization，数据没有显式声明 Acme 的类型。若先推理，会补出该类型，随后 `sh:class Organization` 可通过；如果契约要求提交时就有相应证据，这种补全可能掩盖缺口。本地对照用例验证了这一变化。

SPARQL 也不会仅因为图中存在本体，就自动执行所有 OWL 推理。可以选择预先物化、查询重写或支持指定 entailment regime 的引擎。来源：[SPARQL 1.1 Query](https://www.w3.org/TR/2013/REC-sparql11-query-20130321/) 与 [Entailment Regimes](https://www.w3.org/TR/2013/REC-sparql11-entailment-20130321/)。

## 7. 本地实际验证了什么

使用 Python 3.14.6、RDFLib 7.6.0、OWL-RL 7.6.2 和 pySHACL 0.30.1，在本机内存图上运行。固定 pySHACL 的版本用于复现基础语义，不代表它是当前最新版本。本次没有启动数据库或 Web 服务。

| 检查 | 观察到的结果 |
| --- | --- |
| RDFS 子类 | 销售合同实例补出合同类型 |
| OWL 逆属性 | `C001 hasParty Acme` 补出 `Acme partyOf C001` |
| domain / range | 属性两端补出类型 |
| SHACL 不合格样本 | 报告两个必填缺失、金额类型错误及数值范围错误，共 4 条结果 |
| SHACL 修正样本 | 对扩展后的合法图校验通过 |
| 推理前后 | 签约方缺少类型时先失败，补出类型后通过 |
| OWL 身份与 SHACL 计数 | functional 推出 `sameAs`，两个 RDF 对象值仍违反 maxCount |
| 目标覆盖 | 未被 Contract 类目标选中的记录没有触发该 shape，返回通过 |
| SPARQL 查询 | 仅查显式 Contract 类型时原始图 0 条，扩展图 1 条 |

9 项检查全部通过，测试流程耗时 **0.229484 秒**，含 Python 模块导入与本地报告写入，计时起点见 [results.json](examples/results.json)。模型及 token 不涉及：执行路径没有模型调用、后台模型任务或重试；该数字不包含依赖准备，前期准备失败与安装总耗时未完整采集，明确保留为缺失。

复现命令、环境准备问题和验证限制见 [validation.md](validation.md)。这不是完整 OWL 2 DL 一致性证明、SHACL 标准全套一致性认证、数据库性能测试或生产 E2E 验收。

## 8. 在知识库、RAG 与 Agent 中能做什么

以下是基于标准能力的工程分析，未接入任何现有产品实测，也未测量问答质量提升。

| 需求 | 本体 / 图可能提供的价值 | 仍需补齐的机制 |
| --- | --- | --- |
| 文档实体抽取 | 用固定的组织、合同、义务等概念统一输出 | 原文引用、抽取质量、实体消歧 |
| 跨文档关联 | 按实体身份关联事实 | 别名、主数据匹配及错误合并修复 |
| 问答检索 | 结合类型、关系路径与文本检索构建候选证据 | 检索策略、权限过滤、生成与评测 |
| 多 Agent 协作 | 共享业务词汇与数据契约 | 协议、编排、鉴权、执行状态和确认机制 |
| 输出治理 | SHACL 检查抽取后的图结构 | 错误回流、修复、重试上限、人工判断 |
| 来源解释 | 用来源模型连接事实与证据 | 可信度、有效期、访问权限和变更记录 |

“抽取到图”不必然等于“使用了形式本体”；“使用了 GraphRAG”也不必然表示启用了 OWL 或 SHACL。本体能减少术语歧义，但不能独自证明 LLM 抽出的事实真实。结构通过校验的图仍可能包含虚构实体或错误关系。

涉及来源可考察 [PROV-O](https://www.w3.org/TR/2013/REC-prov-o-20130430/)；涉及传感器、观测与工业对象，可考察 [SOSA / SSN](https://www.w3.org/TR/vocab-ssn/)。它们是具体领域的可复用模型，不能仅凭前缀复用就认定业务语义已经对齐。

## 9. 适用场景与有条件的采用建议

| 场景 | 倾向采用 | 条件及原因 |
| --- | --- | --- |
| 单系统 CRUD，主要检查字段与事务 | 关系 Schema / 应用校验 | 若没有跨域语义需求，引入整套语义栈收益可能不足 |
| 术语、标签、主题和分类导航 | 优先评估 SKOS | 分类与概念映射常不需要复杂 OWL 推理 |
| 跨系统共享实体和关系 | RDF + 轻量 RDFS + SHACL | 前提是先治理 IRI、映射及校验目标 |
| 自动分类、关系推导和本体一致性 | 按问题增加 OWL 与合适推理器 | 需要明确 profile、构造和推理任务 |
| 已有 SQL 数据，想提供语义查询 | 评估 R2RML / 虚拟图 | 不必把存储迁移作为先决条件，需实测查询与映射成本 |
| Agent 从文本抽取业务事实 | 小型本体 + 证据 + SHACL | 先对一个业务闭环验证，不能只看格式通过率 |

[SKOS Reference](https://www.w3.org/TR/2009/REC-skos-reference/) 专门面向词表、分类体系和叙词表的共享与连接。OWL 与 SKOS 可以组合，但 `skos:broader` 不应未经建模论证直接等同 `rdfs:subClassOf`。

本报告建议从“RDF / RDFS + SHACL”起步，仅在确有自动分类、身份或关系推理问题时增加 OWL。这是对当前泛化企业场景的条件性建议；如果已有成熟行业 OWL 本体或必须满足复杂推理任务，选择顺序应相应调整。没有本次性能数据支持任何吞吐量或总成本承诺。

## 10. 从概念到可维护模型的落地路径

### 10.1 先写业务必须回答的问题

从少数 competency questions 开始，例如：哪些销售合同没有已确认的签约主体？某法律实体在哪些合同中承担何种角色？某次修订改变了哪项交付义务？答案需要引用哪段原文？

由这些问题反推概念、关系和校验范围，能避免先画一个包罗万象但没人使用的类层次。先确定“销售合同是一种合同”这样的必要关系，再判断是否需要足够条件定义和推理。

### 10.2 让示例简化与真实领域边界分开

本报告为讲解使用了 `Contract hasParty Organization` 和直接挂载的金额，真实业务可能需要：

- 签约主体包含自然人，此时 range 固定为 Organization 可能过窄。
- 同一组织具有不同参与角色、授权身份和有效期，可能需要 `Participation` 关系节点，而不只是一条 `hasParty`。
- 金额需同时有币种、含税口径、计量单位及版本，不能只存一个 decimal。
- 草稿可以缺字段，已签署或提交审批状态才要求完整，因此可能采用不同 shapes 或条件约束。
- 合同文本、法律合同、签署版本和修订事件应根据业务问题分别建模。

这些是建模建议，未声明为法律规则或某一现有产品的事实。

### 10.3 组织成可版本化的数据契约

建议至少分别管理领域词汇 / 本体、数据映射、shapes、样本与预期报告、身份匹配规则、推理配置及来源模型。变更时回答：旧数据能否继续通过？查询答案会不会改变？是否新增身份合并？哪些推导事实需要重算？

原始事实与推导事实可以分图或分层组织，但具体存储和删除传播策略是产品实现问题。OWL / RDF 的单调推理不等于底层数据不变；源事实被删除或本体更新后，需要维护或重新计算相关推导。

## 11. 标准版本与当前进展

截至本次查询，按各规范页面的实际状态记录，不能把同一版本号下所有文档统称为“已经全部正式发布”。

| 资料 | 本报告基础 / 本次查询状态 |
| --- | --- |
| RDF 1.1 Concepts / RDFS | 2014-02-25 Recommendation，作为本次基础例子依据 |
| OWL 2 第二版系列 | 2012-12-11 Recommendation；Primer 为入门说明，形式细节回到规范性文档 |
| SHACL | 2017-07-20 Recommendation，作为本次 Core 校验依据 |
| RDF 1.2 Concepts | [2026-04-07 Candidate Recommendation Snapshot](https://www.w3.org/TR/2026/CR-rdf12-concepts-20260407/)，页面仍将 RDF 1.1 列为 Latest Recommendation |
| SHACL 1.2 Core | [2026-10-25 Working Draft](https://www.w3.org/TR/2026/WD-shacl12-core-20261025/)，尚不能当作 2017 Recommendation 同等稳定的实现基线 |

RDF 1.2 Concepts 已引入 triple terms 等内容，本文不把这些扩展混入 RDF 1.1 的节点位置与 Turtle 例子；采用时还要逐项核对相应语法、SPARQL、校验器和存储引擎支持。

## 12. 证据范围、限制与未决问题

- **官方资料核对：**W3C 版本化标准与当前 1.2 规范状态，Stanford 本体建模资料，示例库的官方说明。
- **实际执行：**本地 RDF 解析、OWL-RL 闭包、SHACL Core、SPARQL 对照，9 项检查，详见原始结果与报告。
- **图表检查：**共享技能 HTML 自检通过；已核对节点、连线、文字和固定坐标布局。未打开浏览器，未进行浏览器字体与像素级视觉验收。
- **未执行：**完整 OWL 2 DL 推理、引擎横评、大数据测试、实际知识库或 Agent 接入、模型抽取质量评测、生产端到端验证。
- **待业务确认：**目标领域与问题、是否已有行业模型、身份主数据来源、数据完整性时点、是否需要逻辑推理，以及可接受的处理延迟。上述条件会改变落地选择，但不影响三类标准的基础分工。

本次新增专题报告、示例、验证记录和概念图，更新研究总索引；未修改项目 registry，因为该表登记源码 / 产品项目，本专题不对应单一上游仓库。所有产物在研究仓库现有 main 工作区维护，提交与同步状态以 Git 记录为准。

## 一手来源

查询日期均为 2026-10-28。规范性细节优先采用版本化链接；1.2 进展使用当日页面列出的具体快照。

| 来源 | 用途 |
| --- | --- |
| [Stanford：Ontology Development 101](https://protege.stanford.edu/publications/ontology_development/ontology101.pdf) | 本体概念、共享语义及建模问题 |
| [RDF 1.1 Concepts](https://www.w3.org/TR/2014/REC-rdf11-concepts-20140225/) | 三元组、节点、图与 dataset |
| [RDF 1.1 Semantics](https://www.w3.org/TR/2014/REC-rdf11-mt-20140225/) | 语义与蕴含 |
| [RDF Schema 1.1](https://www.w3.org/TR/2014/REC-rdf-schema-20140225/) | 类、子类、domain / range |
| [RDF 1.1 Turtle](https://www.w3.org/TR/2014/REC-turtle-20140225/) | 例子所用语法 |
| [JSON-LD 1.1](https://www.w3.org/TR/2020/REC-json-ld11-20200716/) | 与 JSON 的关系 |
| [OWL 2 Overview](https://www.w3.org/TR/2012/REC-owl2-overview-20121211/) | OWL 文档与语义体系 |
| [OWL 2 Primer](https://www.w3.org/TR/2012/REC-owl2-primer-20121211/) | 开放世界、数据库对照与入门例子 |
| [OWL 2 Structural Specification](https://www.w3.org/TR/2012/REC-owl2-syntax-20121211/) | 公理构造、语法与全局限制 |
| [OWL 2 Direct Semantics](https://www.w3.org/TR/2012/REC-owl2-direct-semantics-20121211/) | 身份、基数和满足关系 |
| [OWL 2 RDF-Based Semantics](https://www.w3.org/TR/2012/REC-owl2-rdf-based-semantics-20121211/) | RDF 式语义与表达范围 |
| [OWL 2 Profiles](https://www.w3.org/TR/2012/REC-owl2-profiles-20121211/) | EL / QL / RL 的任务取向 |
| [SHACL 2017](https://www.w3.org/TR/2017/REC-shacl-20170720/) | Shape、目标、约束、报告、推理关系 |
| [SHACL Advanced Features](https://www.w3.org/TR/shacl-af/) | 高级规则与标准状态边界 |
| [SPARQL 1.1 Query](https://www.w3.org/TR/2013/REC-sparql11-query-20130321/) | 图查询 |
| [SPARQL Entailment Regimes](https://www.w3.org/TR/2013/REC-sparql11-entailment-20130321/) | 查询与推理如何结合 |
| [R2RML](https://www.w3.org/TR/2012/REC-r2rml-20120927/) | 关系数据映射与虚拟图 |
| [SKOS Reference](https://www.w3.org/TR/2009/REC-skos-reference/) | 分类与概念体系 |
| [PROV-O](https://www.w3.org/TR/2013/REC-prov-o-20130430/) | 来源建模 |
| [SOSA / SSN](https://www.w3.org/TR/vocab-ssn/) | 传感器、观测领域本体实例 |
| [pySHACL 0.30.1](https://pypi.org/project/pyshacl/0.30.1/) · [OWL-RL](https://github.com/RDFLib/OWL-RL) | 实测工具 API 与范围，非完整源码审计 |
| [RDF 1.2 Concepts 快照](https://www.w3.org/TR/2026/CR-rdf12-concepts-20260407/) · [SHACL 1.2 Core 快照](https://www.w3.org/TR/2026/WD-shacl12-core-20261025/) | 当日标准进展 |
