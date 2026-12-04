---
title: "LangChain Deep Agents 研究报告"
pubDatetime: 2026-12-01T15:42:11+08:00
description: "Deep Agents 是 LangChain 团队开发的开源 Agent SDK，2025 年 7 月 30 日首次公开。到 2026 年 12 月 1 日，核对到的最新 Python SDK 发行版是 11 月 28 日发布的 0.7.43。近期比较值得关注的是后台委派逐步完善，主 Agent"
tags: ["research"]
---

# LangChain Deep Agents 研究报告

## 结论摘要

Deep Agents 是 LangChain 团队开发的开源 Agent SDK，2025 年 7 月 30 日首次公开。到 2026 年 12 月 1 日，核对到的最新 Python SDK 发行版是 11 月 28 日发布的 `0.7.43`。近期比较值得关注的是后台委派逐步完善，主 Agent 可以先返回任务 ID，子任务继续运行，应用随后查询、更新、取消或接收结果。 [首发文章][launch] · [Python SDK 发行版][pypi] · [11 月官方介绍][async-blog]

它最实用的设计是给 Agent 一套工作台。比如写一份竞品报告时，主 Agent 可以把不同主题交给子 Agent，把长网页存进虚拟文件，最后拿着要点和证据位置做汇总。SDK 把这些能力组装进 LangChain 的工具循环，LangGraph 负责图执行与检查点。适合用来试点涉及多轮搜索、证据整理和长文交付的任务。固定查询、权限判断、引用校验和正式发布仍应由应用代码执行。 [SDK 装配入口][graph-tail] · [官方研究示例][research-agent]

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 上游与标识 | [langchain-ai/deepagents][repo]，工作区标识 `langchain-ai--deepagents` |
| 研究快照 | `deepagents==0.7.43`，完整 commit `f64ab00614b641e5d939222103456c29b16f6215`。[源码树][tree] |
| 研究日期与深度 | 2026-12-01，标准研究。网页文档采用当日公开版本，涉及默认值与执行行为时回查该 commit。 |
| 环境与许可证 | Python 3.11+，MIT。SDK 包元数据标注 Beta，直接依赖 LangChain、LangGraph 和 LangSmith 客户端库。[包元数据][package] · [许可证][license] |
| 研究范围 | 以 Python SDK、研究示例、同步与后台委派为主。CLI、TypeScript 与托管服务按官方资料辨认，未逐项验证功能对等。 |
| 核心问题 | 团队最近发布了什么，长任务如何处理上下文和子任务，适合在什么条件下采用。 |

### 同名组件与近期进展

| 组件 | 用途与证据 |
| --- | --- |
| Deep Agents SDK | 开发者在应用里调用 `create_deep_agent`，传入模型、提示词和业务工具。Python 版本在本仓库，TypeScript 版本有独立仓库。[Python SDK][repo] · [TypeScript SDK][ts] |
| Deep Agents Code | 面向使用者的终端编程助手，入口为 `dcode`，包含交互界面、会话恢复和沙箱选项。独立发布，11 月 28 日的包是 `0.2.16`。[CLI 实现说明][code] · [CLI 发行版][cli-pypi] |
| Managed Deep Agents | LangSmith Cloud 的托管产品。官方标为公开 Beta，负责把 Agent 定义部署成服务。托管能力和 OSS SDK 的接口分别核对。[托管发布说明][managed] |

Python SDK 在 11 月 16 日修复了加入后台子任务时的流式输出，11 月 26 日修复文件匹配工具对中断的传播，11 月 28 日的 `0.7.43` 修复隐藏文件权限规则匹配和记忆文件中代码片段的保留。后台子 Agent 至少在 2026 年 4 月已有官方介绍，11 月公布的是后续用法与能力演进。 [SDK 更新日志][changelog] · [4 月后台委派介绍][async-april] · [11 月官方介绍][async-blog]

## 2. 主要问题与项目价值

| 任务中的具体问题 | SDK 提供的做法 | 应用仍需负责 |
| --- | --- | --- |
| 多主题调研全部塞进一个对话，容易丢失重点 | 通过 `task` 把窄主题交给各自运行的子 Agent，主 Agent 读归纳结果 | 定义委派边界，检查每项交付和来源 |
| 搜索原文、长对话不断占用模型上下文 | 超长结果写入文件后端，旧消息压缩成摘要，保留路径以便按需读取 | 决定资料保留策略、如何引用原文，以及如何处理写入失败 |
| 调研耗时长，用户仍要追问或调整要求 | 配置后台子 Agent，先拿任务 ID，再查状态、补充要求或取消 | 对接任务服务、处理重试和回调鉴权，设计主动交付结果的方式 |
| 产品已有业务权限和审批流程 | 可以包装现有业务工具，并配置文件权限和工具调用审批 | 在服务端确定用户权限，由程序校验并发布结果 |

依据为固定版 [同步子任务][task-run]、[超长工具结果处理][fs-offload]、[历史压缩][summary]、[后台任务接口][async-impl]及[权限入参][graph-perm]。

## 3. 核心能力与边界

| 能力 | 0.7.43 实现与边界 | 依据 |
| --- | --- | --- |
| 计划与工具执行 | 模型决定下一步、何时委派与何时停。通用默认栈从 0.7.0 起移除 `write_todos`，需要时显式加 `TodoListMiddleware()`。某些模型配置仍会加入它。 | 源码与发布记录。[0.7.0 变更][todo-change] · [Codex 模型配置][codex-todos] |
| 工具和上下文文件 | 文件工具通过 `BackendProtocol` 操作；长工具结果可改成路径和预览。Shell 能否执行取决于后端，默认 StateBackend 不提供命令执行。 | 源码。[工厂工具说明][factory-tools] · [工具结果处理][fs-offload] |
| 同步委派 | 默认会按模型配置加入通用子 Agent。普通子任务用任务描述开启自己的消息上下文，部分业务状态可共享。还存在显式 fork 模式。 | 源码。[通用子 Agent][gp] · [子任务输入][task-input] |
| 后台委派 | 启动后返回任务 ID，提供查询、更新、取消、列表工具。需要 Agent Protocol 兼容端点，官方仓库也给了自托管示例。自动通知有执行环境与异步调用条件。 | 源码与官方文档。[运行机制][async-impl] · [自托管示例][async-example] · [异步文档][async-doc] |
| 技能与记忆 | `skills=`、`memory=` 按需装配中间件。技能提供索引和按需加载，记忆文件内容进入模型请求。跨线程持久状态要接入 StoreBackend，按用户或租户选命名空间和实际持久化存储。 | 源码。[装配][graph-tail] · [技能实现][skills] · [记忆实现][memory] · [StoreBackend][store] |
| 人工审批与权限 | 可为指定工具调用配置中断，供人工批准、修改或拒绝。文件权限在文件工具入口执行。应用应在自己的业务工具及执行环境强制权限。 | 源码与官方文档。[权限边界][graph-perm] · [审批文档][hitl] |

## 4. 总体架构

[查看 SDK 架构图](assets/architecture.html)。图中展示 SDK 的装配层、Agent 循环和可替换的数据或执行依赖。

```mermaid
flowchart LR
    A["应用传入任务、模型和工具"] --> F["create_deep_agent 装配"]
    F --> G["LangChain Agent 循环<br/>运行在 LangGraph"]
    G --> M["支持工具调用的模型"]
    G --> T["中间件、文件和业务工具"]
    T --> B["文件后端<br/>默认 StateBackend"]
    T --> S["同步子 Agent"]
    T -.-> Q["可选后台任务服务"]
    G -.-> C["可选检查点存储"]
```

| 组件 | 职责与状态 |
| --- | --- |
| `create_deep_agent` | 解析模型和对应配置，选择文件后端并装配中间件，最终调用 `create_agent`，传入 `checkpointer` 和 `store`。[初始化][graph-init] · [返回图][graph-create] |
| LangChain Agent / LangGraph | 按模型输出在模型、工具和结束之间调度。检查点由调用方或运行环境配置，用来保存线程状态并支撑恢复。[生态层次][layers] · [检查点入参][graph-create] |
| 文件中间件 / 后端 | 默认 StateBackend 把文件写到图的 `files` 通道，虚拟路径由应用所选后端处理。CompositeBackend 可按最长前缀把临时文件和长期记忆放在不同后端。[StateBackend][state] · [CompositeBackend][composite] |
| 委派和业务执行 | 同步子 Agent 作为工具调用返回。后台模式通过 Agent Protocol 建线程和运行记录。搜索或内部知识库查询由业务工具提供，模型由选定的提供方执行。[同步执行][task-run] · [后台启动][async-start] · [搜索工具][search-tool] |

## 5. 核心流程与关键概念

[查看研究示例执行图](assets/research-flow.html)。以下是源码走读，输入是一条研究问题，输出包括消息中的摘要和示例约定的 `/final_report.md`。

```mermaid
flowchart TD
    A["收到研究问题"] --> B["主 Agent 写入任务说明"]
    B --> C["调用 task 委派主题"]
    C --> D["子 Agent 搜索并整理结果"]
    D --> E["返回发现给主 Agent"]
    E --> F["主 Agent 汇总并写出报告"]
```

1. `examples/deep_research/langgraph.json` 将 `research` 入口绑定到 `agent.py:agent`。示例配置研究者、Tavily 搜索、模型及执行指令。任务拆分、写入研究请求、汇总与复查由系统提示引导。[部署入口][research-config] · [Agent 配置][research-agent] · [工作指令][prompts]
2. 主 Agent 的 `task` 验证子 Agent 名称，传入子任务描述。普通子 Agent 用这条描述创建新消息列表，同时可以接收部分共享状态。工具调用会等待该子任务结果，返回结构化响应或最后一条有文本的模型回复，主 Agent 看到的是 `ToolMessage`。无效名称返回可选列表，特定模型拒绝会转成可见结果，部分错误继续向上抛出。[子任务输入][task-input] · [运行与错误][task-run] · [返回值][task-output]
3. 研究子 Agent 用 Tavily 找 URL，再自行抓取网页并转换成 Markdown。页面读取失败会返回错误文本。超长工具结果可能被写入后端，记录路径供再读；历史压缩是另一层机制，尝试先保存旧消息，再用摘要加近期消息继续。历史文件保存失败时会告警并继续尝试压缩，旧材料可能无法从该路径找回。[搜索工具][search-tool] · [长结果写出][fs-process] · [历史压缩失败路径][summary]
4. 主 Agent 按提示把产物写入 `/final_report.md`，并重读研究需求做对照。写文件工具校验路径与权限，再把内容交给选定后端。示例采用默认 StateBackend，产物存在图状态里；若要生成下载件，需要应用显式导出数据。[工作指令][prompts] · [写文件工具][file-write] · [默认后端][graph-init]

示例自带锁文件固定 SDK `0.6.12`，提示里仍要求 `write_todos`。如果按本报告的 `0.7.43` 移植这条流程，需显式配置待办中间件，或更新研究提示。示例里的并行数量和循环次数作为提示参数插入，对业务硬上限应另设程序约束。 [示例锁文件][research-lock] · [示例参数][research-agent] · [0.7.0 变更][todo-change]

## 6. 关键设计与取舍

| 设计 | 收益 | 代价与成立条件 |
| --- | --- | --- |
| 用路径交接资料 | 长网页或证据文本可以放进文件，模型按需取回。对比报告可保留从结论回到原文的路线。[长工具结果][fs-offload] | 多一次读取可能增加耗时。需要可用的存储，且产物保留时间和隔离规则由应用决定。 |
| 同步子 Agent 作为工具 | 给每个研究主题更窄的上下文，主 Agent 只需整合结果；可以接入自定义编译图。[子任务输入][task-input] · [编译接口][task-compile] | 子任务会多跑模型调用，可能重复查询或丢掉细节。主任务等待工具结果，收益要用同一批任务测量。 |
| 后台任务独立建线程 | 主对话可先回答，长任务在后台执行。调用者可用 ID 追踪进度，更新策略支持中断或排队。[启动与状态][async-start] · [更新策略与通知][async-impl] | 服务端要承接恢复、取消、结果投递与鉴权。遇到启动失败，工具返回错误。多租户和故障恢复需要按实际部署验收。 |
| 用模型配置与中间件装配 | 应用可以更换模型、工具和大部分扩展件。个别模型的默认工具和指令也可以不同。[装配入口][graph-tail] · [Codex 模型配置][codex-todos] | 模型换档可能改变工具调用、成本和完成率，模型和 SDK 应一起锁版本并回归。 |

## 7. 适用与不适用场景

| 场景 | 判断 | 条件 |
| --- | --- | --- |
| 多文档调研、跨资料归因、带引文的长报告 | 适合试点 | 可查原文、可回溯来源，并用程序检查引用和最终结构。 |
| 企业知识库内的复杂问答 | 有条件适合 | 现有检索服务提供带权限和证据的工具。先按条件筛文档，开放式问题再交给 Agent。 |
| 表单校验、单次检索、明确的审批或合规流程 | 适合确定性代码或固定 LangGraph 流程 | 流程的权限、必经步骤和写入结果可直接验证；如需读复杂材料，再在指定节点调用模型。 |
| 给用户持续交互、后台跑长任务的产品 | 有条件适合 | 需要 Agent Protocol 运行环境、持久状态、去重和结果投递，按目标部署验证。 |

## 8. 优点、局限与成熟度

SDK 提供同一套 Agent API 下的文件、委派和上下文管理，采用时能减少业务团队反复组装的代码。GitHub 与 PyPI 都可查到近期发布，包元数据仍标注 Beta，0.7 系列也有过默认工具和文件行为变化。上线时的工作量主要在业务工具接入、模型适配、任务状态存储、权限和可观测性。后台任务服务和跨租户隔离需要额外集成。 [SDK 元数据][package] · [变更记录][changelog] · [权限边界][graph-perm]

模型调用次数、Token、耗时、引文准确性和草稿可恢复性会随任务、模型和配置变化。本次未测量这些指标，无法量化它相对现有方案的收益。

## 9. 上手路径与验证情况

Python 3.11+ 环境里安装指定版本，配置与你有权限使用的模型供应商对应的凭据。以下为基于官方入口整理的最小示例，预期返回包含 Agent 回复的图状态。真实网页调研需额外提供搜索和读取工具。 [官方快速开始][quickstart] · [SDK 工厂签名][factory-tools]

```sh
uv add 'deepagents==0.7.43'
```

```python
from deepagents import create_deep_agent

agent = create_deep_agent(
    model="anthropic:claude-sonnet-4-5-20250929",
    system_prompt="你是研究助理。先列出需要查证的问题，再说明证据缺口。",
)
result = agent.invoke({"messages": [{"role": "user", "content": "列出评估一个开源项目的三个问题。"}]})
print(result["messages"][-1].content)
```

| 验证项 | 实际结果 |
| --- | --- |
| 版本与来源 | 独立克隆固定到完整 commit，核对发布标签、项目元数据和许可证。 |
| 示例和核心路径 | 核对示例入口、依赖锁、提示与 Tavily 工具。沿 SDK 同步委派、状态写入、上下文压缩和后台启动实现走读。 |
| 运行与质量 | 本次未安装或启动 SDK，没有跑端到端测试，未调用项目模型或搜索服务。成功率、恢复可靠性、耗时与 Token 留待采用验证。 |

## 10. 研究结论与可借鉴点

- 优先在知识库里的开放式多文档调研试点。检索、ACL 和引文校验继续由程序控制，用 Agent 处理跨材料归纳和补查。让用户先收到草稿，业务校验通过后再把报告发布成可复用结果。
- 先采用有实际收益的两个机制。用文件后端承接长证据，用子 Agent 拆分可独立调查的问题。只有出现用户需要中途互动、任务必须继续跑的需求时，再引入后台任务服务。
- 试点用同一批带标准答案和引文的样本，对比现有固定流程和 Deep Agents 的证据覆盖率、错误引用率、完成耗时、跨主子任务的总 Token 与故障恢复。简单查询如果没有收益，继续走原入口。

[多 Agent 协作比较](../../comparisons/agent-autoloop-vs-orchestrators/README.md) · [研究索引](../INDEX.md) · [项目源码清单](../../projects/registry.json)

[repo]: https://github.com/langchain-ai/deepagents
[tree]: https://github.com/langchain-ai/deepagents/tree/f64ab00614b641e5d939222103456c29b16f6215
[launch]: https://www.langchain.com/blog/deep-agents
[pypi]: https://pypi.org/project/deepagents/0.7.43/
[ts]: https://github.com/langchain-ai/deepagentsjs
[cli-pypi]: https://pypi.org/project/deepagents-code/0.2.16/
[managed]: https://www.langchain.com/blog/introducing-managed-deep-agents
[async-blog]: https://www.langchain.com/blog/agents-are-going-async
[async-april]: https://www.langchain.com/blog/running-subagents-in-the-background
[async-doc]: https://docs.langchain.com/oss/python/deepagents/async-subagents
[hitl]: https://docs.langchain.com/oss/python/deepagents/human-in-the-loop
[layers]: https://www.langchain.com/blog/deep-agents-vs-langchain-vs-langgraph
[quickstart]: https://docs.langchain.com/oss/python/deepagents/quickstart
[license]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/LICENSE#L1-L9
[package]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/pyproject.toml#L1-L36
[changelog]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/CHANGELOG.md#L5-L57
[todo-change]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/CHANGELOG.md#L387-L395
[code]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/code/README.md#L19-L50
[factory-tools]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L296-L327
[graph-perm]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L510-L535
[graph-init]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L644-L708
[gp]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L850-L874
[graph-tail]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L923-L1007
[graph-create]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/graph.py#L1027-L1040
[codex-todos]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/profiles/harness/_openai_codex.py#L70-L88
[task-compile]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L804-L835
[task-output]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L841-L886
[task-input]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L903-L936
[task-run]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/subagents.py#L938-L1018
[async-start]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/async_subagents.py#L818-L857
[async-impl]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/async_subagents.py#L1560-L1645
[fs-process]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/filesystem.py#L3631-L3675
[fs-offload]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/filesystem.py#L3954-L3983
[file-write]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/filesystem.py#L2428-L2469
[summary]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/summarization.py#L1696-L1769
[memory]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/memory.py#L297-L328
[skills]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/middleware/skills.py#L1255-L1332
[state]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/backends/state.py#L38-L47
[store]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/backends/store.py#L111-L139
[composite]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/libs/deepagents/deepagents/backends/composite.py#L228-L291
[research-config]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/langgraph.json#L1-L7
[research-agent]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/agent.py#L18-L59
[search-tool]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/research_agent/tools.py#L16-L88
[prompts]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/research_agent/prompts.py#L3-L18
[research-lock]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/deep_research/uv.lock#L777-L780
[async-example]: https://github.com/langchain-ai/deepagents/blob/f64ab00614b641e5d939222103456c29b16f6215/examples/async-subagent-server/README.md#L1-L14
