---
title: "Codex 与 DeepSeek Harness 的插件和 Agent Loop 扩展能力"
pubDatetime: 2026-11-15T23:09:57+08:00
description: "Codex 插件能带上流程指令、工具、界面和生命周期 Hook。Hook 可以在用户提交时注入开发者上下文、改写受支持工具的参数，或在回合准备结束时要求继续。替换模型的基础指令另有宿主配置入口。DeepSeek Harness 的 Cordis 插件可以直接参与系统提示词组装、改写进入单步的用户消息"
tags: ["comparison"]
---

# Codex 与 DeepSeek Harness 的插件和 Agent Loop 扩展能力

Codex 插件能带上流程指令、工具、界面和生命周期 Hook。Hook 可以在用户提交时注入开发者上下文、改写受支持工具的参数，或在回合准备结束时要求继续。替换模型的基础指令另有宿主配置入口。DeepSeek Harness 的 Cordis 插件可以直接参与系统提示词组装、改写进入单步的用户消息、决定请求失败后是否重试，并替换默认的 Agent Loop 实现。

如果需求是给现有编码 Agent 加团队规范、接业务系统、验收后补跑，Codex 有对应扩展点。如果要控制每一步的上下文、重试、压缩，或让固定状态机拥有整个回合，DeepSeek Harness 的公开组装接口更贴合。

## 范围与版本

研究日期为 2026-11-14。两者在编码 Agent 与工具集成场景重叠。这里比较本地 Agent 的安装包、宿主配置以及运行时控制接口，重点看谁能决定送入模型的内容、工具怎么执行、何时重试与何时结束。

| 对象 | 固定版本 | 范围 |
| --- | --- | --- |
| OpenAI Codex | [`0.169.0`](https://github.com/openai/codex/releases/tag/rust-v0.169.0) · [`d32063f96c2dff1dc96af839b3952abb6acfeda4`](https://github.com/openai/codex/commit/d32063f96c2dff1dc96af839b3952abb6acfeda4) | 开源 Rust runtime、CLI 与 App Server。插件包装和桌面安装条件采用当日 [OpenAI 插件文档](https://developers.openai.com/plugins/build/plugins)。既有 [Codex 研究](../../research/openai--codex/README.md) 使用独立快照。 |
| DeepSeek Harness | [`v0.2.2-rc.3`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.2-rc.3) · [`38a6a5c965aa99ab525161efb7cc5cf1fe62fced`](https://github.com/deepseek-ai/deepseek-harness/commit/38a6a5c965aa99ab525161efb7cc5cf1fe62fced) | DeepSeek 官方开源仓库的 Cordis 运行时，以 `dsh-base` 为主要参照，区分 `sdk-minimal` 与桌面专用 profile。 [官方产品入口](https://www.deepseek.com/harness/en/) · [固定版本架构](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/architecture.md#profiles-and-bundles) |

## 插件包能装什么

| 形式 | Codex | DeepSeek Harness |
| --- | --- | --- |
| 工作流和提示词资源 | `skills/<name>/SKILL.md` 携带流程说明、脚本和资料，按任务进入上下文。`onboardingSkill` 用于安装后的设置流程。`interface.defaultPrompt` 是界面中的示例提问。 [插件打包](https://developers.openai.com/plugins/build/plugins) | Skills、Agent 指令、persona 或独立提示词模块。原生模块可在全局或指定 Agent 的 scope 注册带顺序的 prompt section 和动态 context。 [默认组装](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/bundle/base/cordis.patch.yml#L305-L321) · [提示词接口](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/subsystems/system-prompt.md) |
| 外部能力、原生工具和界面 | MCP server 配置可提供工具、资源及可选 MCP App UI。`.app.json` 映射已注册的 app/connector。 [插件架构](https://developers.openai.com/plugins/concepts/plugins) · [插件打包](https://developers.openai.com/plugins/build/plugins) | 包可挂载 MCP、注册原生工具、slash command、事件监听器、服务及其 provider，也可扩展 Web 客户端或接入外部协议驱动。 [扩展示例](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/cookbook/extension-cookbook.md) · [能力接口与实现](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/capability-seams.md) |
| 生命周期 Hook | `hooks/hooks.json` 或 manifest 引用的 Hook 定义，运行命令脚本。当前官方发布指南把带 Hook 的插件列为桌面手动安装方式，公共插件目录不接收这类包。脚本须在执行环境可用，安装后还需信任 Hook 定义。 [打包与信任要求](https://developers.openai.com/plugins/build/plugins#bundled-mcp-servers-and-lifecycle-hooks) · [运行时加载](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/session/mod.rs#L6143-L6175) | 原生插件在进程内订阅 Cordis 类型化事件，按事件契约观察或返回控制决策。另有实验性 Codex 和 Claude Code 命令 Hook 桥接。 [事件与回合](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/architecture.md#events) · [Codex 桥接范围](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/experimental/hooks-codex/README.md#known-limitations-and-deferred-work) |
| 打包与交付 | 通用 Agent Plugins 使用根目录 `plugin.json` 和可选 `mcp.json`。也支持 `.codex-plugin/plugin.json` 兼容布局、`.mcp.json`、`.app.json` 和资源文件。旧式 `commands` 有转为 Skill 的迁移代码。 [打包文档](https://developers.openai.com/plugins/build/plugins) · [安装包解析](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core-plugins/src/manifest.rs#L48-L79) · [命令迁移](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core-plugins/src/command_migration/plugin.rs#L25-L53) | npm 形态的 bundle 在 `package.json` 声明 `dsh.bundle.patch`，YAML 决定挂哪些模块、启停或覆盖哪些配置。可以通过 registry、Git 或本地包安装到指定 profile。实验性的插件索引提供发现和版本选择。 [Bundle 发布](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/user/develop/basic/publish.md) · [插件索引](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/user/guide/plugin-market.md) |

## 提示词和 Loop 能改到哪一层

| 想控制的环节 | Codex `0.169.0` | DeepSeek Harness `v0.2.2-rc.3` |
| --- | --- | --- |
| 加入指令、随会话动态提供上下文 | Skill 提供工作流指令。`SessionStart`、`UserPromptSubmit` 等 Hook 的 `additionalContext` 可进入开发者上下文。Hook 输出里的 `systemMessage` 用于界面告警。 [Hook 文档](https://learn.chatgpt.com/docs/hooks) · [上下文角色实现](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/context/hook_additional_context.rs#L19-L34) | `ctx.systemPrompt.section()` 追加、排序或按作用域覆盖同名段落。`ctx.systemPrompt.context()` 提供按步骤与请求尝试刷新、进入会话历史的动态上下文。 [提示词注册与组装](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/system-prompt/src/index.ts#L475-L523) · [请求前刷新](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent-loop/src/agent.ts#L447-L485) |
| 替换宿主基础指令或系统提示词 | 宿主 `config.toml` 的 `model_instructions_file` 替换本地 runtime 的 `base_instructions`。`developer_instructions` 提供另一层开发者指令。自建 App Server 客户端可在 `thread/start` 传 `baseInstructions`、`developerInstructions`。这些入口由配置或客户端控制。 [配置参考](https://learn.chatgpt.com/docs/config-file/config-reference) · [配置读取](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/config/mod.rs#L4250-L4269) · [线程启动字段](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L64-L110) | 原生插件可设 `complete: true`，该 scope 中只保留此系统提示词段落。有效的完整段落只能有一个。`system-prompt/assemble` 能整体变换普通组装后的 sections、contexts 与 variables，最后仍由 `complete` 段落优先。工具声明由工具注册表提供，压缩及历史也有各自的契约。 [完整段落契约](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/system-prompt/src/index.ts#L53-L75) · [组装实现](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/system-prompt/src/index.ts#L633-L695) |
| 改写用户消息 | `UserPromptSubmit` 可以拒绝或附加开发者上下文。通过后入账的是原 `input_item`。要改写用户文本，可由自己的 App Server 客户端在提交前处理。 [输入接纳实现](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/session/turn.rs#L1039-L1075) · [App Server](https://learn.chatgpt.com/docs/app-server) | `agent/pre-step` 可拒绝提出的 step，或返回替换后的 `UserMessage[]`。首个 step 被拒绝可结束该回合。生效消息由默认 loop 写入 session log，再构造请求。 [步骤事件](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent/src/runtime-types.ts#L339-L372) · [步骤接纳](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent-loop/src/agent.ts#L289-L321) |
| 控制模型请求、流与重试 | `PreModelRequest` / `PostModelRequest` 观察每次模型请求尝试，可记录状态及可用的 `token_usage`。Hook 输出仅用于诊断，对请求没有阻止或改写决策。宿主可配置其 provider 的重试上限。 [模型 Hook](https://learn.chatgpt.com/docs/hooks#premodelrequest-and-postmodelrequest) · [诊断实现](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/hooks/src/events/model_request.rs#L134-L151) · [重试配置 schema](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/config.schema.json#L3280-L3310) | 可注册模型 adapter，用 `llm/stream` 包装模型流，用 `agent/request-error` 决定 `retry`。`agent/request` 已弃用，仅能调整部分请求控制项。模型和推理强度在 step 准备前选定，同一步重试沿用选择。 [LLM 流实现](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/llm/llm/src/index.ts#L1174-L1199) · [重试与请求选择](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent-loop/src/agent.ts#L548-L655) |
| 工具执行前后 | `PreToolUse` 可拦截或改写受支持工具的输入。`PermissionRequest` 可允许或拒绝当前审批请求。`PostToolUse` 可追加上下文或用阻断反馈替代返回给模型的结果。任意 MCP 输出替换字段 `updatedMCPToolOutput` 当前未实现。 [Hook 文档](https://learn.chatgpt.com/docs/hooks#pretooluse) · [运行时决策](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/hook_runtime.rs#L196-L373) | `ctx.tools.register()` 注册工具，`restrict()` 按 Agent 限制可见和可调用集合，`guard()` 实施最终拒绝。`tools/pre-execute` 做准入，`tools/execute` 包装执行，`tools/post-execute` 变换归一化结果。执行包装中可替换执行信号，调用身份固定。 [工具接口](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/tools/src/events.ts#L7-L49) · [工具注册表](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/tools/src/index.ts#L128-L190) |
| 继续、结束和调度 | `Stop` 在宿主原本准备结束时可提供继续理由。源码把该理由作为一条新用户提示记入历史，在同一 `run_turn` 里继续采样。客户端也可通过 App Server 发起或引导 turn。 [Stop 文档](https://learn.chatgpt.com/docs/hooks#stop) · [继续分支](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/session/turn.rs#L805-L855) | `agent/turn-stopping` 配合 `steer()` 把工作排进同一回合的下一步，`followup()` 排到后续回合。内置 `/goal` 的 driver 经 `followup()` 调度同一会话的后续轮次。完整 step 顺序与收尾也可由自定义 `AgentFactory` 对应的 loop 实现控制。 [收尾判断](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent-loop/src/agent.ts#L396-L407) · [原生继续示例](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/experimental/hooks-codex/src/index.ts#L258-L272) · [Goal driver](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/goal/goal-round-driver/src/index.ts#L188-L212) |
| 上下文压缩和运行时结构 | `PreCompact`、`PostCompact` 能在压缩前后停止，宿主有阈值设置，部分压缩路径读取可配置的摘要 prompt。安装包 manifest 没有替换 compaction 实现或主循环的公开字段。内部 Rust `ExtensionRegistry` 由 App Server 或 CLI 宿主注册，适用于自建宿主或源码二开。 [压缩实作](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/compact.rs#L193-L236) · [本地自动压缩 prompt](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/compact.rs#L118-L150) · [配置参考](https://learn.chatgpt.com/docs/config-file/config-reference) · [宿主 Rust 扩展](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/app-server/src/extensions.rs#L72-L130) | `ctx.compaction` 的 provider 决定何时压缩、保留哪些历史及如何摘要。会话持久化、模型 adapter、工具执行器也有各自的装配入口。整段替换可接管 Agent 工厂与其运行时行为。 [压缩契约](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/compaction/compaction/src/index.ts#L110-L143) · [持久化与其他服务](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/capability-seams.md) · [AgentFactory](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent/src/index.ts#L165-L205) |

## 执行路径与替换成本

```mermaid
flowchart TB
    subgraph C[Codex]
        direction LR
        C1[加载插件的 Skill、MCP 和 Hook] --> C2[宿主构造模型上下文]
        C2 --> C3[宿主发起模型请求并执行工具]
        C3 --> C4[宿主判断是否收尾]
        C4 -->|Stop 提供继续内容| C2
    end
    subgraph D[DeepSeek Harness]
        direction LR
        D1[Profile 加载插件并由 AgentFactory 创建 Agent] --> D2[默认 Loop 组装提示词并接纳 step]
        D2 --> D3[绑定 LLM adapter 并执行工具]
        D3 --> D4[Loop 检查收尾与待处理消息]
        D4 -->|工具或 steer 触发下一步| D2
    end
```

**Codex** 的包加载器解析 Skill、MCP、app 和 Hook 路径，宿主再构造有效 Hook 集合。模型请求则由 `run_turn` 取历史并交给 `run_sampling_request` 构造。每次尝试的 Hook 输出没有返回到 prompt 构造路径。Rust 源码里的 `ExtensionRegistry` 是另一个扩展层，App Server 在启动代码中显式注册目标、记忆、Skills、MCP 等扩展。安装包与宿主 Rust 扩展的入口不同。 [Manifest 解析](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core-plugins/src/manifest.rs#L374-L397) · [采样调用](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/session/turn.rs#L624-L655) · [尝试级 Hook](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/core/src/session/turn.rs#L2939-L2976) · [宿主注册表](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/app-server/src/extensions.rs#L72-L130)

**DeepSeek Harness** 的默认 `agent-loop` 从 `dsh-base` 配置加载，初始化投影后通过 `ctx.agents.setFactory(this)` 注册。`ctx.agents.create()` 和 `.resume()` 委托给注册的工厂。替换默认 loop 时，可以由 profile patch 禁用旧条目，再 `insert` 一个提供新工厂的模块。当前 YAML 的 `name` 在覆盖已有 `id` 时只是匹配断言。工厂槽只接受一个实例。新实现如需保留既有 UI、SDK 和可恢复会话，需实现相应 Agent handle、会话事件及投影、取消与清理语义。这是源码可确认的组装方式，第三方整环替换在本次未启动验证。 [默认条目](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/bundle/base/cordis.patch.yml#L523-L535) · [Patch 实现](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/vendor/include/src/patch.ts#L62-L106) · [默认工厂初始化](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent-loop/src/index.ts#L289-L337) · [工厂准入与委托](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent/src/index.ts#L367-L435)

一个直接影响迁移的差异是，DeepSeek Harness 的实验性 Codex Hook 桥只接 `SessionStart`、`UserPromptSubmit`、`PreToolUse`、`PostToolUse`、`Stop`。本版本的 `Stop` 载荷中 `stop_hook_active` 固定为 `false`，`last_assistant_message` 固定为 `null`，也不执行 `continue: false` 的 Codex 语义。依赖这些字段的验收脚本需按 DeepSeek 原生的回合与会话事件重新实现。 [桥接限制](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/experimental/hooks-codex/README.md#known-limitations-and-deferred-work)

## 场景选择

| 场景 | 选择 | 条件与成本 |
| --- | --- | --- |
| 给现有 Codex 发布领域流程、接入数据和操作 | Codex Skill + MCP，交互需要时加 MCP App UI | 复用现有宿主。工作流由模型按上下文执行。 [插件架构](https://developers.openai.com/plugins/concepts/plugins) |
| 收尾前检查验收状态，未通过就让同一回合再做一轮 | Codex `Stop` Hook | 在可运行并信任 Hook 的部署中使用。由脚本判断验收状态和续步次数。 [Stop](https://learn.chatgpt.com/docs/hooks#stop) |
| 覆盖一份固定的基础指令 | Codex 宿主配置或 App Server | 团队能控制本地配置或线程创建。仍可使用 Codex 已有工具与步骤流程。 [配置参考](https://learn.chatgpt.com/docs/config-file/config-reference) · [线程启动](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L64-L110) |
| 按角色或步骤更改系统提示词、用户输入、工具集合，或定制重试及历史保留 | DeepSeek Harness 的 Cordis 插件，保留默认 loop | 开发并维护原生模块。按目标 profile 和模型 adapter 核对实际装配与语义。 [核心接口](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/docs/subsystems/core.md) |
| 用代码规定跨回合或跨 Agent 的计划、执行和验证顺序 | Codex App Server 客户端，或 DeepSeek Harness 的 `ctx.workflowEngine` / SDK | 由外层编排持有状态和退出条件，复用每个 Agent 的默认 loop。DeepSeek 默认 `workflow` 工具由模型提交脚本，要求流程强制时应由应用发起固定工作流。 [Codex App Server](https://learn.chatgpt.com/docs/app-server) · [DeepSeek 工作流契约](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/workflow/tool-workflow/README.md) |
| 改变单回合中调用模型与工具的顺序，让自定义状态机决定每一步 | DeepSeek Harness 自定义 loop | 通过独立 profile 装配。复用原客户端时，需验证事件、恢复、工具授权和取消契约。 [AgentFactory 约定](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/core/agent/src/index.ts#L165-L205) |

Codex 开源仓库采用 Apache-2.0。公开插件可走官方分发路径，Hook 交付受宿主入口和信任条件约束。DeepSeek Harness 仓库采用 MIT，本次核对的发行是候选版本。Cordis bundle 能挂载应用代码，采用时需确认 `engines.dsh` 或 peer 依赖兼容、目标 profile 是否包含所需服务，以及宿主对第三方代码的信任边界。包版本检查本身只检查兼容性。 [Codex 许可证](https://github.com/openai/codex/blob/d32063f96c2dff1dc96af839b3952abb6acfeda4/LICENSE) · [DeepSeek Harness 许可证](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/LICENSE) · [Profile 兼容性](https://github.com/deepseek-ai/deepseek-harness/blob/38a6a5c965aa99ab525161efb7cc5cf1fe62fced/packages/boot/app-boot/README.md#profiles)

## 验证与未决项

本次下载两份固定 commit 的公开源码归档，静态追踪了安装包解析、提示词与输入接纳、模型请求、工具执行和回合收尾路径。通过源码区分了 Cordis YAML 覆盖与工厂替换，以及 Codex 请求观察 Hook 与可产生控制决策的 Hook。没有安装插件、运行 Agent 或调用模型。图为基于上述路径的 Mermaid 概览，当前宿主未发现共享 `diagram-design` 技能。

目标桌面或托管环境的脚本执行与分发权限、特定 profile 的插件共存、第三方替换 loop 后与 Web/SDK 的回归兼容仍需部署实测。模型效果、运行开销和生产可靠性未测量。
