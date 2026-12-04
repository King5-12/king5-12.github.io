---
title: "Rea 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "可以把 Rea 理解成给现有 AI Agent 配的一套“软件拆解与取证工具箱”（本地 CLI 与 MCP 工具层）。好比检查一台没有图纸的设备：宿主 Agent 负责提问题、解读现象、编写和测试重建代码；Rea 则负责打开软件发布包或程序文件、调用专业分析器提取内部结构，再把结果连同来源位置和还没"
tags: ["research"]
---

# Rea 研究报告

## 结论摘要

可以把 Rea 理解成给现有 AI Agent 配的一套“软件拆解与取证工具箱”（本地 CLI 与 MCP 工具层）。好比检查一台没有图纸的设备：宿主 Agent 负责提问题、解读现象、编写和测试重建代码；Rea 则负责打开软件发布包或程序文件、调用专业分析器提取内部结构，再把结果连同来源位置和还没查清的盲区一起交回去。[E01](evidence.md#e01)、[E29](evidence.md#e29)

它最值得研究的部分是统一的分析工作流与证据契约。举个例子：调查一个 Electron 桌面应用的某项功能时，Rea 能直接从目录或 `app.asar` 里梳理出应用图和静态语义图；遇到原生二进制程序，则通过 Hopper、Ghidra 或 IDA 提取函数档案。后续追踪、版本对比和导出可以直接复用这份带编号的证据，不用反复重跑；遇到动态关系或间接调用等静态无法证实的地方，结果会明确保留“未知项”，不会靠猜测补齐。[E02–E16](evidence.md#e02)

本次建议是深入验证，并借鉴其证据建模。对发布包调查、Electron 功能理解、版本差异和原生程序局部分析，它有明确价值；落地前要确认目标格式、宿主与引擎版本。完整原始源码恢复、业务行为等价、效果优于人工分析和生产可靠性，本次均未证实。[E06](evidence.md#e06)、[E07](evidence.md#e07)、[E16](evidence.md#e16)

版本边界很重要：截至 2026-10-11，npm 最新版为 6.4.0，发布 commit 为 `a56f7bb668ab23fec8d33f7af353ac7ed2fe1895`；本次研究的 `main` 快照 `bcd350c365030a5d210208c0a8dc238302c43303` 比它多 97 个提交。WASM、HarmonyOS 包图等新增功能不能直接视为 npm 6.4.0 已提供。以下实现分析以固定源码为准。[版本快照](upstream-snapshot.json)、[发布差异](https://github.com/morluto/rea/compare/rea-agents-6.4.0...bcd350c365030a5d210208c0a8dc238302c43303)

2026-10-11 完成标准资料与源码研究，追踪三条代表性路径；该阶段未安装 Rea 依赖或运行分析器。2026-10-12 另完成 npm 6.4.0 的本地 Skill、CLI/MCP 安装和小型静态分析验证，未运行目标应用或外部分析引擎。详见[证据导航](evidence.md)、[验证记录](validation.md)与[发布版安装验证](validation.md#local-installation-20261012)。

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 将发布产物与运行观察转成可供 Agent 消费、复核和继续调查的逆向分析工具 |
| 项目标识 | `morluto--rea` |
| 上游 / 官方文档 | [morluto/rea](https://github.com/morluto/rea) · [rea.tools](https://rea.tools/) · [固定版本文档](https://github.com/morluto/rea/tree/bcd350c365030a5d210208c0a8dc238302c43303/docs) |
| 源码依据 | `bcd350c365030a5d210208c0a8dc238302c43303`，main；包内版本字符串为 6.4.0 |
| 源码快照 | [固定树](https://github.com/morluto/rea/tree/bcd350c365030a5d210208c0a8dc238302c43303)；本地独立源码目录 `projects/morluto--rea/` |
| 已发布版本 | npm latest 6.4.0 / GitHub tag `rea-agents-6.4.0`；与研究源码分开记录 |
| 文档版本 | 该 commit 内 README、docs、6.2 迁移说明和配套 skill；官网仅用于导航，动态查询见快照 |
| 研究日期 / 深度 | 2026-10-11 / 标准研究 |
| 研究问题 | 定位、主架构、核心执行路径、证据如何建立、可借鉴设计和采用条件 |
| 产品范围 | 开源 CLI/MCP 服务及其本地 provider/adapter；深读 JS/Electron、证据、原生会话和 Ghidra 函数路径；其他格式按官方文档核对范围 |
| 许可证 | 固定版本 [LICENSE](https://github.com/morluto/rea/blob/bcd350c365030a5d210208c0a8dc238302c43303/LICENSE) 为 MIT；外部引擎和依赖仍有各自的获取与许可条件 |
| 运行前提 | Node 22.x ≥22.19、24.x ≥24.11，或 26+；npm；目标相关的外部工具另配。[E22](evidence.md#e22) |

## 2. 主要问题与项目价值

| 用户 / 场景 | 问题与通常做法 | Rea 的解决方式 | 价值及边界 |
| --- | --- | --- | --- |
| 产品与兼容性开发 | 功能只存在于安装包或程序中，需要手工检查文件、反编译和行为 | 用同一 CLI/MCP 调用包检查、JS 图、原生函数与运行观察 | 让 Agent 能针对具体功能继续提问；重建正确性仍需独立验收 |
| 逆向分析人员 | 多个引擎的结果、地址、目标版本和局限难以统一管理 | provider-neutral Evidence、固定目标 digest、analysis profile 和函数档案 | 保留来源，支持跨工具工作流；不同引擎的伪代码和覆盖范围仍不等价 |
| 发布与版本调查 | 两份构建中的变化难与源文件、IPC、native addon 对齐 | 应用图、版本比较、source-to-bundle 比较、native handoff | 支持解释结构变化；静态变化不自动等于运行行为变化 |
| Agent 工具开发者 | 工具输出易变、过大或失去来源，后续模型推理难复核 | 严格 schema、内容标识、会话引用、未知项和分页视图 | 便于复用证据和减少重复传输；需要维护契约与证据迁移 |

上述价值来自已核对路径 [E02](evidence.md#e02)、[E07](evidence.md#e07)、[E08](evidence.md#e08)、[E14–E16](evidence.md#e14)。节省时间、模型质量和成本的幅度属于待实测事项。

## 3. 核心能力与边界

| 能力 | 实现方式及前提 | 边界 | 证据情况 |
| --- | --- | --- | --- |
| JavaScript / Electron 静态分析 | 原生工作流；目录/ASAR 库存、Babel AST、source map、应用图与语义图 | 不执行目标 JS；动态表达式、混淆、缺失 unpacked 文件会留下未知或部分覆盖 | 主实现及 CLI/MCP 调用者核对：[E02–E06](evidence.md#e02) |
| 原生二进制与函数分析 | 外部 Hopper/Ghidra/IDA + 桥接适配；会话绑定具体引擎和 profile | 目标格式、架构、引擎和宿主有条件；输出是伪代码/汇编与引擎观察 | 会话及 Ghidra 函数路径核对：[E13–E17](evidence.md#e13) |
| 功能追踪、版本/导出形状比较 | 对已有 Evidence 构图、选 seed、遍历和比较；可关联 native 证据 | 图连通不证明运行可达；未匹配不证明功能不存在 | 实现、示例与调用者核对：[E07](evidence.md#e07) |
| .NET assemblies | 原生 PE/CLI 元数据和 CIL 静态读取，不要求原生反编译引擎 | 普通 managed 路线不拆 single-file host 或 IL2CPP；NativeAOT 走不同原生路径 | 官方范围核对：[E18](evidence.md#e18) |
| 网页 / Electron / 进程观察 | CDP/V8 attach；主动 Playwright、Electron 或 PTY scenarios 各有独立工作流 | 被动观察与主动运行的权限、数据和生命周期不同；进程 capture 有 Linux/macOS 等前提 | 官方契约核对，未运行：[E19](evidence.md#e19) |
| 包与资源、Android、固件等 | 内部 inventory reader；APK/JADX、ADB、Apktool、JEB、Binwalk/Unblob 等外部工具按任务提供 | 工具依赖与宿主限制分别判断；包库存不等于代码语义或漏洞分析 | 官方声明和入口范围核对：[E20](evidence.md#e20) |
| WASM / HarmonyOS 包图 | main 的 WABT 适配 / 共享包库存投影 | 两条能力均在 6.4.0 发布后新增；WAT 是解码表达，HarmonyOS 目前聚焦库存 | 文档与发布比较：[E21](evidence.md#e21) |
| Evidence、Unknown、视图与导出 | 原生 schema、不可变账本、完整 bundle、摘要/选择视图、snapshot | 同会话引用会过期；传输完整不保证底层分析完整；旧记录有版本迁移成本 | 核心实现核对：[E08–E12](evidence.md#e08)、[E25](evidence.md#e25)、[E30](evidence.md#e30) |

“原生工作流”表示 Rea 自身实现了调用和规范化逻辑。实际反编译、浏览器和外部解包器的能力仍取决于对应工具，不能从工具名称或发现成功推断可用性。

## 4. 总体架构

[可阅读的 HTML 架构图](assets/architecture.html)采用 `diagram-design` 的工作区 default profile、`doc-wide` 尺寸。图中 9 个节点、8 条连接；将同类适配器合并，箭头表示调用或记录关系。源码依据和合并范围写在图注中。

```mermaid
flowchart LR
  Caller[宿主 Agent / CLI 用户] --> Entry[CLI / MCP 入口]
  subgraph REA[Rea 本地实现]
    Entry --> Workflows[共享应用工作流]
    Workflows --> Binding[BinarySession / Provider 选择]
    Workflows --> Adapters[静态分析 / 运行观察适配器]
    Workflows --> Ledger[EvidenceLedger / Unknown]
    Ledger --> Followup[视图 / 追踪 / Bundle 导出]
  end
  Binding --> Engines[Hopper / Ghidra / IDA]
  Adapters --> Targets[本地包 / 明确选择的运行目标]
```

| 组件 / 层 | 职责 | 关键接口与依据 |
| --- | --- | --- |
| executable dispatcher、CLI、main | 分流一次性 CLI 和长期 stdio MCP；处理配置与关闭 | `scripts/rea.mjs`、`src/cli.ts`、`src/main.ts`：[E01](evidence.md#e01) |
| MCP server / contracts | 注册工具，输入校验，记录 Evidence，返回 structuredContent 或错误 | `registerElectronTools`、`toolResult`：[E02](evidence.md#e02)、[E11](evidence.md#e11) |
| application services | 统一分析、追踪、比较；CLI/MCP 的共享用例层 | `JavaScriptApplicationService`、`FunctionAnalysisEvidence`：[E03](evidence.md#e03)、[E15](evidence.md#e15) |
| BinarySession、Registry、Router | 一条连接中的当前原生目标、引擎绑定、profile、缓存和生命周期 | `createBinarySession`、`BinarySession`：[E13](evidence.md#e13)、[E14](evidence.md#e14) |
| 静态与运行适配器 | 读取产物、启动自有源码解析 worker，或执行所选观察工作流 | JS/ASAR：[E04](evidence.md#e04)；其余范围：[E18–E20](evidence.md#e18) |
| 引擎桥接 | 将分析端口适配到实际引擎；Ghidra 使用 headless Java bridge | `ReaGhidraBridge.java`：[E16](evidence.md#e16) |
| domain | 纯数据模型、关系推导、比较、身份与一致性验证 | `evidence`、`javascriptFeatureTrace`、`residualUnknown`：[E07](evidence.md#e07)、[E08](evidence.md#e08)、[E30](evidence.md#e30) |
| investigation records | 内存账本、未知项修订，导入/导出和后续引用 | `EvidenceLedger`、`EvidenceInputResolver`：[E10](evidence.md#e10)、[E12](evidence.md#e12) |

部署形态主要是本地 Node 进程及按需使用的引擎/子进程。MCP 会话拥有当前原生目标及账本；一次性 CLI 自行取得并清理资源。证据默认在会话内保存，持久交接依靠导出的 bundle 或匹配 target/provider/profile 的 snapshot。切换目标可保留已取得的 Evidence，`close_binary` 清除会话记录。[E01](evidence.md#e01)、[E10](evidence.md#e10)、[E12](evidence.md#e12)、[E13](evidence.md#e13)

本地分析的数据仍会作为工具结果交给宿主 Agent，进一步的数据流取决于 Agent 的模型后端及配置；“分析在本地”本身不能证明整条推理链离线。这是官方 README 的数据边界说明。[固定 README](https://github.com/morluto/rea/blob/bcd350c365030a5d210208c0a8dc238302c43303/README.md#L269-L275)

## 5. 核心流程与关键概念

[可阅读的 HTML 核心执行流程图](assets/core-flow.html)以 JavaScript/Electron 静态分析为主路径，展示从绝对路径校验、固定库存与受控 worker AST 解析，到显式保留未知项、封装 Evidence 并在账本中复用追踪的 8 个核心环节。

### JavaScript/Electron：从发布包到可追踪证据

输入是明确选择的绝对目录或 ASAR 路径，例如 Electron 的 `app.asar`。专用 CLI 的调用和 MCP `analyze_javascript_application` 均进入同一服务；这个流程不需要先打开原生二进制。[E02](evidence.md#e02)

```mermaid
flowchart TD
  Input[绝对目录 / ASAR 路径] --> Validate[校验参数与目标]
  Validate --> Inventory[固定库存与文件 digest]
  Inventory --> Parse[自有 worker 静态解析 AST]
  Parse --> Graph[应用图 / 语义图 / Electron 边界]
  Graph --> Evidence[封装并验证完整 Evidence]
  Evidence --> Output[MCP 账本与结果 / CLI 输出]
  Output --> Trace[按 seed 追踪 / 比较 / 视图]
```

| 步骤 | 实际实现与状态变化 | 失败或未知的处理 |
| --- | --- | --- |
| 1. 接收与校验 | CLI 参数转为服务输入，MCP 根据工具契约接收；schema 检查 | 输入、权限、格式与 provider 错误有不同诊断 |
| 2. 固定产物 | canonical inventory 记录 root digest、manifest、图标识及完整性矛盾 | 默认完整性检查失败关闭；显式 record-and-continue 会记录不可信字节与部分覆盖 |
| 3. 读取与分析 | reader 获取相关文件，释放读取资源；独立 worker 解析目标文本 | 不运行目标 JS；超时/容量/取消可能留下已完成事实的部分 Evidence |
| 4. 构建关系 | imports、bundled modules、source maps、Electron 边界进入 ApplicationGraph，语义关系进入 SemanticGraph | 动态值、解析失败、缺失来源仍有局限，coverage 与结果一起保留 |
| 5. 建立证据 | 封装 `derived / shipped-artifact` 记录并生成内容标识 | 必须通过结构与身份验证；标识证明内容一致性，不证明推断真实 |
| 6. 输出与复用 | MCP 先记录后交付，CLI 关闭自有资源并输出；后续用 Evidence ID 或 inline 记录 | 结果过大时有显式 transport 错误和导出/视图路径；跨连接引用需导入 |
| 7. 功能追踪 | 验证已有图，以 module、IPC 等 seed 遍历关系并关联 native handoff | 未匹配和静态可达只给其证据范围内的结论 |

直接实现与调用者见 [E02–E07](evidence.md#e02)、[E09](evidence.md#e09)、[E11](evidence.md#e11)。源码中的“不执行目标代码”由 AST 路径支撑；Rea 仍可能启动它自己控制的分析 worker，二者应分开理解。

一个体现特色的细节是 Electron IPC：只有唯一且精确的字面量通道匹配才形成对应推断；动态通道保留表达式和未知状态。即使匹配成功，代码仍提示不能据此证明 handler 在运行时注册或可达。[E06](evidence.md#e06)

### 原生二进制：从目标绑定到函数档案

`open_binary` 解析目标后，通过 registry/router 选择引擎和 analysis profile。`BinarySession` 排空已有调用、关闭旧 client、分配 `runId`、调用新 client 的 health，成功后才激活目标。查询可使用相同绑定下的 snapshot/cache。[E13](evidence.md#e13)、[E14](evidence.md#e14)

选定 Ghidra 后，`analyze_function` 进入 Java bridge，实际取得反编译结果、汇编、调用者/被调用者、引用、字符串、基本块和 native API/p-code 数据，再由 `FunctionAnalysisEvidence` 校验并封装证据。无法解析的间接流和反编译诊断继续附在结果中。[E15](evidence.md#e15)、[E16](evidence.md#e16)

`auto` 有多个有效深度引擎时返回 ambiguity，需要明确选择；运行失败不会自动改用另一引擎。Ghidra 的 universal Mach-O 输入需要先取单架构 slice；IDA 的部分工作流没有 `binary_overview`，应按会话可用性选操作。[E14](evidence.md#e14)、[E17](evidence.md#e17)、[配套说明](https://github.com/morluto/rea/blob/bcd350c365030a5d210208c0a8dc238302c43303/.agents/skills/reverse-engineer-anything/SKILL.md#L105-L118)

| 核心概念 | 含义及作用 |
| --- | --- |
| Evidence | 一次观察/派生结果，记录 artifact、provider/profile、结果、来源位置、证据等级、局限和关联证据 |
| confidence / authority | `observed/derived/inferred` 等证据性质和来源类别；它们是类别，不是概率分数 |
| ApplicationGraph / SemanticGraph | 分别组织跨文件/进程/产物关系与静态语义事实，使后续查询复用已取得信息 |
| AnalysisProfile / Binding | 固定引擎版本与分析条件，限定缓存、比较和 snapshot 的适用范围 |
| Retained reference | 同会话中某条已保存 Evidence 的精确引用；后续工具读取它，不需要重跑 producer |
| ResidualUnknown | 有修订链的问题记录，保存支持/反驳证据、所需 authority、建议 probe 和解决状态 |

依据：[E07–E14](evidence.md#e07)、[E30](evidence.md#e30)。

## 6. 关键设计与取舍

| 设计 | 收益 | 代价与成立条件 |
| --- | --- | --- |
| 证据作为统一数据契约 | 内容标识、原始/规范化结果、profile 和来源让后续判断可追溯 | 完整记录较大，校验和迁移成本高；hash 校验不等于来源可信或行为正确。[E08](evidence.md#e08)、[E25](evidence.md#e25) |
| 精确引擎绑定、失败不自动 fallback | 避免一次调查混入另一引擎的不同语义、伪代码或 profile | 使用者必须解决引擎不可用和多候选选择；统一接口仍需保留能力差异。[E14](evidence.md#e14)、[E16](evidence.md#e16) |
| 静态事实、关系推断、运行观察分层 | 模型能看到结论成立的范围，空结果不被默认为功能缺失 | 需要额外 runtime 证据才能回答行为问题，流程会更长。[E06](evidence.md#e06)、[E07](evidence.md#e07)、[E19](evidence.md#e19) |
| 会话引用、完整保留、选择视图 | 减少 producer 重跑和大 payload 往返，支持 export 后交接 | 引用有连接作用域；response budget、model context 和分析 coverage 是不同限制。[E10–E12](evidence.md#e10)、[E24](evidence.md#e24) |
| 受控 worker 与显式生命周期 | 可取消、限时、记录部分结果，并跟踪清理失败 | 外部引擎仍可能冷启动昂贵；资源控制与宿主差异不能简化成通用沙箱保证。[E04](evidence.md#e04)、[E05](evidence.md#e05)、[E13](evidence.md#e13) |
| 未知项有状态和证据要求 | 未决问题可以被后续 probe 继续验证，避免只留在聊天文字中 | 要维护状态、修订与引用一致性；需要调用方把它纳入调查习惯。[E30](evidence.md#e30) |

## 7. 适用与不适用场景

| 场景 / 需求 | 判断 | 理由与采用前提 |
| --- | --- | --- |
| Electron 某项功能、IPC、包内模块理解 | 适合先试 | 静态路线依赖较少、关系有坐标和 digest；先选完整 `app.asar`/解包目录并确认发布版能力 |
| 发布包差异、接口/行为假设调查 | 有条件适合 | 版本比较和图追踪可用；行为等价还需同条件运行观察与对照用例 |
| 原生程序局部逻辑、函数与引用分析 | 有条件适合 | 要有匹配目标和宿主的引擎；保留工具特有的表达、间接流和缺失符号边界 |
| .NET 元数据和 CIL、APK 静态调查 | 有条件适合 | 按对应格式、工具链和版本声明验证；native/runtime 部分另外取证 |
| 为已有 Agent 增加可复核的调查能力 | 值得借鉴与验证 | MCP、CLI 和 Evidence 能接入宿主；需要处理能力发现、模型输出预算和版本迁移 |
| 拥有完整源码，常规梳理仓库架构 | 优先使用常规源码工具 | 上游配套 skill 自己将普通源码架构分析排除出 REA 工作流；本次也未用 REA 分析 REA 源码。[E29](evidence.md#e29) |
| 希望一次命令完整恢复任意软件源码和原业务行为 | 当前证据不能支持采用 | JS 图、WAT、伪代码和引擎观察各有具体局限；仍需宿主 Agent 重建及独立验收 |
| 要求整条链离线、统一支持所有宿主/引擎 | 需先验证硬条件 | 本地分析不自动决定模型后端；宿主能力和 provider 支持矩阵有明确限制 |

场景判断是基于前述实现的分析推断，并非性能或质量实测结论。

## 8. 优点、局限与成熟度

优势有具体实现支撑：CLI/MCP 共享用例，证据记录有完整性验证与不可变账本，Electron/native 跨层关系保留推断范围；公开测试定义还覆盖引用等价、清除、跨连接、CLI/stdout 与 MCP structured result 等行为。[E02](evidence.md#e02)、[E08](evidence.md#e08)、[E26](evidence.md#e26)、[E27](evidence.md#e27)

主要局限是采用面的复杂度：不同格式要求不同工具链，统一 provider 仍有能力差异，动态/混淆代码与间接流需要更多证据；大应用同时面对解析资源、图结果、MCP 帧和模型上下文限制。成功保留完整 Evidence 也不能保证其中的 value-flow 或 graph coverage 完整。[E05](evidence.md#e05)、[E11](evidence.md#e11)、[E17](evidence.md#e17)、[E24](evidence.md#e24)

2026-10-11 的维护快照显示：仓库创建于 2026-04-14、未归档，最近五个 release 从 6.0.0 到 6.4.0 集中在 10 月 8–11 日，研究快照又比 6.4.0 多 97 个提交。它处于快速演进阶段；采用时应固定 package、skill、引擎和证据契约，分别评估升级。这些活动信号不能替代稳定性证据。[元数据](upstream-snapshot.json)、[6.4.0 release](https://github.com/morluto/rea/releases/tag/rea-agents-6.4.0)

上游将 module、composition、boundary、acceptance、conformance、evaluation 与 real-toolchain lanes 分开，CI 配置包含测试分片。这是验证设计较完整的信号。本次只读了相关测试与配置，未运行完整 suite、复核所有真实引擎报告或进行模型 trial，因此不声明所有平台和集成都已可靠。[E28](evidence.md#e28)

部署和维护成本随目标变化：JS 静态分析可先从 Node/npm 路线开始；原生、APK、固件需要额外引擎及版本匹配；持久证据需要迁移管理。6.2 已改变 Evidence 的返回位置与身份字段，6.4.0 release 也列有契约变化，直接将旧数据补字段并继续使用并不可靠。[E20](evidence.md#e20)、[E25](evidence.md#e25)、[6.4.0 版本说明](https://github.com/morluto/rea/releases/tag/rea-agents-6.4.0)

## 9. 上手路径与验证情况

### 最小上手路径

以下是按官方文档与当前发布版本整理的使用说明，本次未执行。示例中的绝对路径需要换成明确选择的应用目录或 ASAR 文件。

先验证一次性静态分析：

```sh
npx --yes rea-agents@6.4.0 analyze-javascript-application "/absolute/path/to/app.asar" --json
```

预期得到 Evidence；读取 `normalized_result` 看图、Electron summary、统计及局限，保留 `evidence_id`。Electron 在 macOS 上通常应选择 `.app` 内的 `app.asar` 或解包目录；专用命令接收目录/ASAR，不应假设任意 `.app` 或单个 JS 文件都走同一路线。[E02](evidence.md#e02)、[官方 JS 使用说明](https://github.com/morluto/rea/blob/bcd350c365030a5d210208c0a8dc238302c43303/docs/javascript-artifact-reconstruction.md#L19-L66)

需要集成 Agent 时，可以先查看配置计划：

```sh
npx --yes rea-agents@6.4.0 setup --client codex --dry-run --json
```

确认对应 MCP 和配套工作流版本后再按自己的配置约定接入。setup 会修改注册与 skill；skill-only 只增加说明。对原生目标，还需准备对应引擎；连接后使用实际 `tools/list` 与 `binary_session.result.tool_availability` 判断操作，而非只看 README 的工具名。[E23](evidence.md#e23)、[E24](evidence.md#e24)、[E29](evidence.md#e29)

大型应用可在 MCP 使用 `detail: "summary"` 保存完整 analysis 并返回视图，随后根据 `parent_evidence_id` 调用 `inspect_analysis_view`；需要跨会话保留时，在关闭前导出 Evidence bundle。6.2 后成功 Evidence 直接在 `structuredContent`，不要照旧示例读取嵌套的 `.evidence`。[E12](evidence.md#e12)、[E24](evidence.md#e24)、[E25](evidence.md#e25)

### 验证记录

| 问题 | 本次方法 | 结果与限制 |
| --- | --- | --- |
| 研究版本和发布版本是否一致 | 独立浅克隆、Git 状态、GitHub compare、npm view | 源码干净；固定 SHA；latest 6.4.0；源码 ahead 97。查询快照已保存 |
| 核心能力是否仅是 README 宣传 | 追踪 JS 分析、图追踪、原生会话/Ghidra dossier 的直接实现与调用者 | 确认上述路径存在及主要失败/状态边界；未执行 Rea runtime |
| 证据是否可追溯与复用 | 读取 identity、Ledger、引用解析、MCP 交付及相关测试定义 | 确认结构与实现策略；未执行上游单元/集成测试 |
| 报告和图表是否可读、可追溯 | 文档链接/固定 SHA/路径/行号核验、diagram self-check 与本地图表渲染 | 结果见[验证记录](validation.md)；这些检查验证研究产物，不验证 Rea 的分析效果 |
| 速度、效果、成本与行为重建质量 | 需要指定样本、模型、引擎、资源和验收 oracle | 未执行，保留为未确认 |

详细数据在[验证记录](validation.md)、[产物检查](artifact-validation.json)和[版本查询快照](upstream-snapshot.json)。

## 10. 研究结论与可借鉴点

建议将 Rea 作为已有 Agent 的专业调查能力进行样本验证。先选一个明确功能和完整的 JS/Electron 产物，要求每个结论引用 Evidence 与位置；再根据剩余问题扩展到真实原生引擎或受控运行观察。若目标的格式、引擎或宿主不在已确认范围，采用建议应暂缓。[E06](evidence.md#e06)、[E17](evidence.md#e17)、[E19](evidence.md#e19)

对我们设计 Agent 工具链，最值得借鉴的是以下四点：

1. 让工具输出携带来源、执行条件、证据性质与局限，避免只有自然语言结论。
2. 将未知项保存为能继续调查的记录，解决状态需要证据支持。
3. 将取证与后续推导分开，已有 Evidence 可以被选择视图、追踪与比较复用。
4. 固定 provider/profile，并显式处理目标切换、取消、部分结果和清理失败。

这些设计可迁移到工业文档解析、系统诊断和 Agent 评测，但要将 Rea 的 artifact/地址模型换成业务对象和真实来源；它们不能直接证明业务推断正确。这是从已核对设计得到的迁移推断。[E08](evidence.md#e08)、[E10](evidence.md#e10)、[E13](evidence.md#e13)、[E30](evidence.md#e30)

会改变采用结论的关键未决问题如下：

| 未决问题 | 下一步取得的证据 |
| --- | --- |
| 你的实际目标是否受支持 | 固定 package + 引擎 + OS/架构，完成一次真实目标分析并检查不可用事实 |
| 图追踪是否足以解释目标功能 | 已知源码/受控 fixture 作为 oracle，对照静态边界、运行观察和误判 |
| 重建代码是否行为等价 | 固定输入/输出、边界与失败用例，针对重建功能重复对照测试 |
| 大应用是否可在资源与模型预算内使用 | 记录冷启动、总时间、峰值资源、覆盖状态、传输和模型消耗 |
| 证据升级能否持续复用 | 从目标旧版本 bundle/snapshot 演练导入与迁移，保持旧记录及完整版本关系 |

## 参考资料与相关产物

- [证据与源码导航](evidence.md)：30 组固定版本证据、调用路径与外部资料。
- [验证记录](validation.md) · [版本查询快照](upstream-snapshot.json) · [产物检查](artifact-validation.json)。
- [HTML 架构图](assets/architecture.html) · [HTML 核心执行流程图](assets/core-flow.html)：共享图表技能生成，正文含 GitHub 可读概览。
- [上游主页](https://github.com/morluto/rea) · [6.4.0 release](https://github.com/morluto/rea/releases/tag/rea-agents-6.4.0) · [npm 包](https://www.npmjs.com/package/rea-agents)。
- [本仓库研究流程](../../.agents/references/research-workflow.md) · [研究总索引](../INDEX.md)。
