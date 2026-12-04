---
title: "主流大模型 API 协议格式与交互方式比较"
pubDatetime: 2026-10-12T01:15:05+08:00
description: "目前接入主流大模型，首先应认识五个通用协议家族：OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini Interactions、Google Gemini generateContent。此外，还有 Coh"
tags: ["comparison"]
---

# 主流大模型 API 协议格式与交互方式比较

目前接入主流大模型，首先应认识五个通用协议家族：OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini Interactions、Google Gemini generateContent。此外，还有 Cohere Chat、阿里云 DashScope、Amazon Bedrock Converse、腾讯云原生 API、讯飞星火原生 WebSocket 等格式。

这不是全球 API 的固定总数，而是本报告针对主流国内外厂商的实用分类。同一家厂商可以同时提供多种协议，同一个协议也可以通过普通 HTTP、SSE 流式或 WebSocket 交互。Claude Code 属于 Agent 执行器，它自己的 CLI / SDK 接口与底层模型 API 需要分别理解。

关于“各自优缺点、哪种更适合 Agent、哪种功能更多、哪些能力无法仅换字段复制”，见[Agent 能力与取舍比较](agent-capabilities.md)。其中补充了 Interactions 相对 generateContent 的明确功能缺口，以及 Responses 的模型相关 Multi-agent beta 等原生差异。

从程序员的协议契约理解差异，见[同一订单查询的五协议往返](protocol-contracts.md)：包含完整输入与工具定义、调用对象、结果回传、最终回答，以及 Items / Steps 事件、调用 ID 与会话续接的区别。

原始研究日期：2026-10-11；Agent 能力与取舍补充复核：2026-10-12。范围：通用生成、工具调用、流式 / 实时交互、Agent 调用；补充专用任务与历史接口的定位。不比较模型效果、价格或上下文长度。依据为所标日期可访问的官方协议文档；闭源云 API 不适用源码 commit 固定版本，具体接口版本在示例中标明。

所有请求均为协议说明示例；返回数据为人工构造的裁剪示例，ID、回答和 token 数不是实测结果。`YOUR_API_KEY`、工作区、部署名、签名及会话 ID 都需要替换。省略字段不表示服务端不会返回这些字段。下列模型名用于展示官方文档中的调用方式，不代表所有地区、账户与套餐均已开放。

## 1. 先区分三个层次

| 层次 | 回答的问题 | 例子 |
| --- | --- | --- |
| 模型协议 | 请求、消息、工具调用和返回结果长什么样？ | Chat Completions、Responses、Messages、Interactions |
| 传输与执行方式 | 一次返回、逐段返回、持续双向交互，还是稍后取结果？ | HTTP JSON、SSE、WebSocket、WebRTC、Background、Batch |
| Agent 接口 | 谁管理任务、上下文、工具执行、文件、权限和会话？ | Claude Code CLI / Agent SDK、托管 Agents API |

例如，“通过 Python SDK 调用 Responses，开启 SSE，模型要求调用一个自定义工具”同时涉及三件不同的事：SDK 是封装，Responses 是模型协议，SSE 是传输方式；自定义工具的实际执行仍由应用承担。

`curl`、Python SDK、JavaScript SDK 不是三种模型协议。同样，REST、JSON、SSE 也不是与 Chat Completions 并列的模型产品名。

## 2. 主流厂商采用哪些格式

下表只记录官方资料中确认的入口；未列出的协议不能据此判定为“不支持”。兼容入口经常只覆盖部分模型、部分参数或特定套餐。

### 2.1 国外厂商与平台

| 厂商 / 平台 | 已确认的主要入口 | 接入时最应注意的区别 | 官方依据 |
| --- | --- | --- | --- |
| OpenAI | Responses、Chat Completions、Realtime；另有 Agents、Decisions | 新项目推荐 Responses；Chat Completions 仍受支持；Agent 与实时语音是另一个接口层次 | [迁移指南](https://developers.openai.com/api/docs/guides/migrate-to-responses)、[Agents](https://developers.openai.com/api/docs/guides/agents-api/overview)、[Realtime](https://developers.openai.com/api/docs/guides/realtime) |
| Anthropic / Claude | Messages；Claude Code CLI / Agent SDK；Managed Agents | Messages 使用内容块；Code 的运行时负责工具循环；Managed Agents 是托管会话 | [Messages](https://platform.claude.com/docs/en/api/messages/create)、[Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)、[Managed Agents](https://platform.claude.com/docs/en/managed-agents/events-and-streaming) |
| Google / Gemini | Interactions、generateContent、Live；Chat Completions 兼容入口 | 当前新项目推荐 Interactions；generateContent 仍完全支持；Live 是双向音视频会话 | [Interactions](https://ai.google.dev/gemini-api/docs/interactions-overview)、[generateContent](https://ai.google.dev/api/generate-content)、[兼容入口](https://ai.google.dev/gemini-api/docs/openai) |
| xAI / Grok | Responses、Chat Completions | 官方将 Chat Completions 标为旧式入口，推荐 Responses | [文本生成](https://docs.x.ai/developers/model-capabilities/text/generate-text) |
| Mistral | Chat Completions 风格的 `/v1/chat/completions` | 工具、模型参数及托管功能仍须按 Mistral 文档核对 | [Chat API](https://docs.mistral.ai/api/endpoint/chat) |
| Cohere | 原生 `/v2/chat` | 输入也是 messages，但返回为 `message`，且有文档 / 引用等原生结构 | [Chat v2](https://docs.cohere.com/v2/reference/chat) |
| Amazon Bedrock | Converse / ConverseStream、InvokeModel；当前也有 Responses、Chat Completions、Messages 等入口 | AWS 鉴权、模型路由、runtime / mantle 平台及能力覆盖不同 | [API 选择](https://docs.aws.amazon.com/bedrock/latest/userguide/apis.html)、[Converse](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html) |
| Azure OpenAI | Responses、Chat Completions 等 OpenAI 风格入口 | Azure 域名、部署名、API key / Entra 身份不同 | [Azure Responses](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses) |

### 2.2 国内厂商与平台

| 厂商 / 平台 | 已确认的主要入口 | 示例地址或边界 | 官方依据 |
| --- | --- | --- | --- |
| DeepSeek | Chat Completions、Anthropic Messages 兼容；官方 Codex 接入资料声明原生 Responses | Chat 为 `https://api.deepseek.com/chat/completions`；Messages 基址为 `https://api.deepseek.com/anthropic`；Responses 接入页本次正文抓取受限，未实调 | [Messages 兼容](https://api-docs.deepseek.com/guides/anthropic_api/)、[Codex 接入](https://api-docs.deepseek.com/quick_start/agent_integrations/codex/) |
| 阿里云百炼 / 通义千问 | Chat Completions、Responses、Messages、DashScope 原生 | 新文档使用工作区 / 地域专属域名；旧 DashScope 域名仍有兼容入口 | [协议总览](https://help.aliyun.com/zh/model-studio/qwen-api-reference) |
| 月之暗面 / Kimi | Chat Completions、Responses、Messages | 同一模型可接 OpenAI / Claude 工具生态，仍须核对对应入口 | [API 入门](https://platform.kimi.com/docs/get-api-key)、[Codex](https://platform.kimi.com/docs/guide/codex-kimi)、[Claude Code](https://platform.kimi.com/docs/guide/claude-code-kimi) |
| 智谱 / GLM | Chat Completions；Claude Code 的 Anthropic 兼容入口 | 普通对话示例 `/api/paas/v4/chat/completions`；Code 接入用 `/api/anthropic`，套餐和模型映射有区别 | [对话补全](https://docs.bigmodel.cn/api-reference/模型-api/对话补全)、[Claude Code](https://docs.bigmodel.cn/cn/coding-plan/tool/claude) |
| MiniMax | Chat Completions、Messages 兼容 | OpenAI 基址 `https://api.minimax.io/v1`；Anthropic 基址 `https://api.minimax.io/anthropic` | [OpenAI 兼容](https://platform.minimax.io/docs/api-reference/text-openai-api)、[Anthropic 兼容](https://platform.minimax.io/docs/api-reference/text-anthropic-api) |
| 火山方舟 / 豆包 | Chat Completions、Responses | 北京入口为 `/api/v3/chat/completions`、`/api/v3/responses`；模型及部署选择须核对 | [Responses 协议](https://docs.volcengine.com/docs/ark/create-model-responses-api?lang=zh)、[工具调用](https://www.volcengine.com/docs/82379/1958524?lang=zh) |
| 腾讯混元 / TokenHub | 云 API 原生 ChatCompletions；TokenHub 的 Chat Completions、Responses、Messages | 原生 API 使用腾讯云签名；TokenHub 使用 API key，但不同模型支持面不同 | [原生接口](https://cloud.tencent.com/document/product/1729/105701)、[兼容入口](https://intl.cloud.tencent.com/zh/document/product/1300/80632) |
| 百度千帆 / 文心及平台模型 | OpenAI 兼容的 Chat Completions | 基址 `https://qianfan.baidubce.com/v2`；千帆同时托管多个厂商模型 | [OpenAI 兼容](https://cloud.baidu.com/doc/qianfan-docs/s/Fm9l6ocai) |
| 讯飞星火 | 原生 WebSocket；HTTP Chat Completions 风格入口 | HTTP 入口使用 API Password；原生 WebSocket 使用 URL 签名，鉴权不能混用 | [WebSocket](https://www.xfyun.cn/doc/spark/Web.html)、[HTTP](https://www.xfyun.cn/doc/spark/HTTP调用文档.html) |
| 阶跃星辰 / StepFun | OpenAI 风格 Chat Completions | 官方 SDK 示例基址为 `https://api.stepfun.com/v1` | [官方接入示例](https://platform.stepfun.com/) |

因此，“国内模型协议”和“国外模型协议”不是两套互斥标准。国内厂商普遍提供兼容入口，也可能保留原生格式；国外厂商同样提供跨生态兼容入口。

## 3. 五个通用模型协议：同一问题的请求与返回

以下均问“2+2 等于多少，只返回结果”，以排除任务本身的差异。

### 3.1 OpenAI Chat Completions

请求：

```http
POST https://api.openai.com/v1/chat/completions
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "gpt-6-astra",
  "messages": [
    {"role": "user", "content": "2+2 等于多少，只返回结果"}
  ]
}
```

返回节选：

```json
{
  "id": "chatcmpl_demo",
  "object": "chat.completion",
  "choices": [
    {
      "index": 0,
      "message": {"role": "assistant", "content": "4"},
      "finish_reason": "stop"
    }
  ],
  "usage": {"prompt_tokens": 20, "completion_tokens": 1, "total_tokens": 21}
}
```

核心是 `messages → choices[].message`。历史对话通常由客户端按顺序再次提交；服务端存储一条 completion 不等于自动建立可连续对话的会话。系统指令常放在 `system` 或 `developer` 消息中，具体角色支持随模型和兼容厂商变化。

优势是生态广、适配多厂商容易；代价是新能力经常成为厂商扩展字段。同一个路径不保证推理参数、图片、音频、结构化输出或托管工具完全一致。[OpenAI 协议](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)

### 3.2 OpenAI Responses

准确名称是复数 **Responses API**。请求：

```http
POST https://api.openai.com/v1/responses
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "gpt-6-astra",
  "instructions": "只返回计算结果",
  "input": [
    {
      "role": "user",
      "content": [{"type": "input_text", "text": "2+2 等于多少"}]
    }
  ],
  "store": false
}
```

返回节选：

```json
{
  "id": "resp_demo",
  "object": "response",
  "status": "completed",
  "output": [
    {
      "id": "msg_demo",
      "type": "message",
      "role": "assistant",
      "status": "completed",
      "content": [{"type": "output_text", "text": "4", "annotations": []}]
    }
  ],
  "usage": {"input_tokens": 20, "output_tokens": 1, "total_tokens": 21}
}
```

核心是 `input → output Items`。`output` 中可以混合文本消息、推理项、函数调用和工具执行项，不能假设 `output[0]` 永远是最终文本。SDK 的 `output_text` 常是聚合便利属性，应与原始 HTTP JSON 区分。

可以通过 `previous_response_id` 或 Conversations 引用服务端状态，也可以像上例一样使用 `store:false`、由客户端管理上下文。它不是强制有状态。内置工具、结构化事件、多模态和后台执行在此协议中更统一；接入跨厂商时则必须核对兼容范围。[协议](https://developers.openai.com/api/reference/resources/responses/methods/create)、[状态管理](https://developers.openai.com/api/docs/guides/conversation-state)、[迁移比较](https://developers.openai.com/api/docs/guides/migrate-to-responses)

### 3.3 Anthropic Messages

请求：

```http
POST https://api.anthropic.com/v1/messages
x-api-key: YOUR_API_KEY
anthropic-version: 2023-06-01
Content-Type: application/json

{
  "model": "claude-opus-5-5",
  "max_tokens": 128,
  "system": "只返回计算结果",
  "messages": [
    {"role": "user", "content": "2+2 等于多少"}
  ]
}
```

返回节选：

```json
{
  "id": "msg_demo",
  "type": "message",
  "role": "assistant",
  "content": [{"type": "text", "text": "4"}],
  "stop_reason": "end_turn",
  "usage": {"input_tokens": 20, "output_tokens": 1}
}
```

核心是 `messages → content blocks`。系统指令在顶层 `system`；`messages` 中主要是 `user` 和 `assistant`，不能原样搬入 OpenAI 的 `role:system`。`content` 可包含 text、image、tool_use、tool_result、thinking 等不同块，具体支持按模型核对。`max_tokens` 是 Messages 创建请求的重要必填参数。

适合保留 Claude 原生工具、推理与缓存语义。基础 Messages 多轮对话仍由调用者提交历史；Claude Code 的会话管理不应归因于 Messages 自动记住用户。[Messages 协议](https://platform.claude.com/docs/en/api/messages/create)、[工具使用](https://platform.claude.com/docs/claude/docs/tool-use)

### 3.4 Google Gemini Interactions

这是当前 Gemini 新项目需要认识的入口。请求：

```http
POST https://generativelanguage.googleapis.com/v1/interactions
x-goog-api-key: YOUR_API_KEY
Content-Type: application/json

{
  "model": "gemini-3.8-flash",
  "system_instruction": "只返回计算结果",
  "input": "2+2 等于多少"
}
```

返回节选：

```json
{
  "id": "int_demo",
  "object": "interaction",
  "status": "completed",
  "steps": [
    {"type": "model_output", "content": [{"type": "text", "text": "4"}]}
  ]
}
```

核心是 `input → interaction.steps`。步骤可表达模型输出、函数调用及托管工具等过程；可以用 `previous_interaction_id` 继续，或关闭存储并自行管理上下文。它把交互过程建模为资源，适合多轮工具流程及 Agent 相关能力。

截至研究日，官方将 Interactions 作为新项目推荐入口，generateContent 仍完全支持。旧教程中的 `outputs` 不是本报告使用的当前 schema：2026 年 5 月变更迁移到 `steps`，旧 schema 已移除。不要仅凭相似的 `input` 字段就把它当成 OpenAI Responses，二者的步骤类型、续接 ID 与事件格式不同。[官方定位](https://ai.google.dev/gemini-api/docs/interactions-overview)、[v1 协议](https://ai.google.dev/api/interactions-api-v1)、[schema 变更](https://ai.google.dev/gemini-api/docs/interactions-breaking-changes-may-2026)

### 3.5 Google Gemini generateContent

请求：

```http
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent
x-goog-api-key: YOUR_API_KEY
Content-Type: application/json

{
  "systemInstruction": {"parts": [{"text": "只返回计算结果"}]},
  "contents": [
    {"role": "user", "parts": [{"text": "2+2 等于多少"}]}
  ],
  "generationConfig": {"maxOutputTokens": 128}
}
```

返回节选：

```json
{
  "candidates": [
    {
      "content": {"role": "model", "parts": [{"text": "4"}]},
      "finishReason": "STOP"
    }
  ],
  "usageMetadata": {"promptTokenCount": 20, "candidatesTokenCount": 1, "totalTokenCount": 21}
}
```

核心是 `contents[].parts → candidates[].content.parts`。模型名在 URL 中，回答角色叫 `model`，字段大量使用 camelCase。`parts` 支持文本、媒体、函数调用等类型。SDK 可以替用户管理 chat 历史，但底层生成请求仍需要相应上下文。

它是成熟的 Gemini 原生接口，适合已有集成及仍依赖其特定能力的项目；不能因为当前推荐 Interactions，就认定 generateContent 已关闭或立即应迁移。[协议](https://ai.google.dev/api/generate-content)、[文本调用](https://ai.google.dev/gemini-api/docs/generate-content/text-generation)

## 4. 原生与平台格式：不是所有 API 都长成 OpenAI 的样子

### 4.1 Cohere Chat v2

```http
POST https://api.cohere.com/v2/chat
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "command-a-plus-05-2026",
  "messages": [{"role": "user", "content": "2+2 等于多少，只返回结果"}]
}
```

返回节选：

```json
{
  "id": "cohere_demo",
  "finish_reason": "COMPLETE",
  "message": {"role": "assistant", "content": [{"type": "text", "text": "4"}]},
  "usage": {
    "billed_units": {"input_tokens": 20, "output_tokens": 1},
    "tokens": {"input_tokens": 20, "output_tokens": 1}
  }
}
```

与 Chat Completions 的相似处是输入 messages；不同处是没有 `choices` 外层，原生文档输入、引用和 usage 结构也不同。名称都叫 Chat 不代表同一协议。[Cohere v2](https://docs.cohere.com/v2/reference/chat)

### 4.2 阿里云 DashScope 原生

以下为北京工作区的纯文本生成入口，工作区域名须替换：

```http
POST https://YOUR_WORKSPACE_ID.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/text-generation/generation
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "qwen-plus",
  "input": {"messages": [{"role": "user", "content": "2+2 等于多少，只返回结果"}]},
  "parameters": {"result_format": "message"}
}
```

返回节选：

```json
{
  "request_id": "dashscope_demo",
  "output": {
    "choices": [
      {"message": {"role": "assistant", "content": "4"}, "finish_reason": "stop"}
    ]
  },
  "usage": {"input_tokens": 20, "output_tokens": 1, "total_tokens": 21}
}
```

核心是 `input + parameters → output`。协议接近对话格式，但字段封装、任务路径和原生参数不同；多模态模型还可能使用其他服务路径。DashScope SDK 的返回包装也应与实际 HTTP body 分开理解。[原生协议](https://help.aliyun.com/zh/model-studio/qwen-api-via-dashscope)

如果改用同平台的 Chat Completions 兼容入口，请求形状就变成第三节的格式；这不是换了模型，而是换了 API 方言。[Chat 兼容](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions)、[Responses 兼容](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-responses)

### 4.3 Amazon Bedrock Converse

示例模型 ID 用于说明路径位置；实际需选择当前 AWS 区域可用的模型或推理配置。

```http
POST https://bedrock-runtime.us-east-1.amazonaws.com/model/amazon.nova-lite-v1:0/converse
Authorization: AWS4-HMAC-SHA256 YOUR_SIGNED_AUTHORIZATION
Content-Type: application/json

{
  "system": [{"text": "只返回计算结果"}],
  "messages": [{"role": "user", "content": [{"text": "2+2 等于多少"}]}],
  "inferenceConfig": {"maxTokens": 128}
}
```

返回节选：

```json
{
  "output": {"message": {"role": "assistant", "content": [{"text": "4"}]}},
  "stopReason": "end_turn",
  "usage": {"inputTokens": 20, "outputTokens": 1, "totalTokens": 21},
  "metrics": {"latencyMs": 120}
}
```

Converse 是 AWS 平台跨模型的统一消息 API，内容块使用 `text`、`toolUse`、`toolResult` 等结构。鉴权、区域、模型标识与 OpenAI 服务不同；流式 ConverseStream 使用 AWS EventStream，不应直接当成 SSE 解析。Bedrock 还有保留厂商 body 的 InvokeModel，及当前其他兼容协议入口，不能把 Bedrock 等同于 Converse。[Converse 协议](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html)、[平台 API 对比](https://docs.aws.amazon.com/bedrock/latest/userguide/apis.html)

### 4.4 腾讯云原生 ChatCompletions

这里的 `ChatCompletions` 是腾讯云 Action 名，不表示请求完全遵循 OpenAI 的字段格式。

```http
POST https://hunyuan.tencentcloudapi.com/
Authorization: TC3-HMAC-SHA256 YOUR_SIGNED_AUTHORIZATION
X-TC-Action: ChatCompletions
X-TC-Version: 2023-09-01
X-TC-Timestamp: YOUR_UNIX_TIMESTAMP
Content-Type: application/json

{
  "Model": "hunyuan-turbos-latest",
  "Messages": [{"Role": "user", "Content": "2+2 等于多少，只返回结果"}],
  "Stream": false
}
```

返回节选：

```json
{
  "Response": {
    "Choices": [
      {"Message": {"Role": "assistant", "Content": "4"}, "FinishReason": "stop"}
    ],
    "Usage": {"PromptTokens": 20, "CompletionTokens": 1, "TotalTokens": 21},
    "RequestId": "tencent_demo"
  }
}
```

区别是大写开头字段、腾讯云 Action / Version / 签名与外层 `Response`。若改走 TokenHub 的 OpenAI 兼容路径，则用小写 `model/messages` 和 API key。二者应配置成不同适配器。[原生接口](https://cloud.tencent.com/document/product/1729/105701)、[TokenHub 协议](https://intl.cloud.tencent.com/zh/document/product/1300/80632)

### 4.5 讯飞星火原生 WebSocket

以 Lite 入口说明。先建立经签名的连接，地址形状为 `wss://spark-api.xf-yun.com/v1.1/chat?authorization=SIGNED_VALUE&date=ENCODED_DATE&host=spark-api.xf-yun.com`。然后发送一帧 JSON：

```json
{
  "header": {"app_id": "YOUR_APP_ID", "uid": "demo_user"},
  "parameter": {"chat": {"domain": "lite", "temperature": 0.5, "max_tokens": 128}},
  "payload": {"message": {"text": [{"role": "user", "content": "2+2 等于多少，只返回结果"}]}}
}
```

最后一帧返回节选：

```json
{
  "header": {"code": 0, "sid": "spark_demo", "status": 2},
  "payload": {
    "choices": {
      "status": 2,
      "seq": 0,
      "text": [{"role": "assistant", "content": "4", "index": 0}]
    },
    "usage": {"text": {"prompt_tokens": 20, "completion_tokens": 1, "total_tokens": 21}}
  }
}
```

核心是 `header / parameter / payload` 三段结构，通过多个帧返回。`status:2` 表示结束，`sid` 用于本次会话诊断，不表示自动保存长期上下文；历史仍须按接口要求提交。WebSocket 只说明传输双向，不等于实时语音模型。星火另有 HTTP 兼容入口，不能混用鉴权与 body。[原生 WebSocket](https://www.xfyun.cn/doc/spark/Web.html)、[HTTP 入口](https://www.xfyun.cn/doc/spark/HTTP调用文档.html)

## 5. 工具调用：相同任务，不同格式

共同任务：“查询 SKU A100 的库存”。模型先要求调用 `get_inventory({sku:"A100"})`；应用执行库存查询，得到 `{stock:12}`；将结果送回模型，模型再生成回答。

下面的 JSON 是各阶段的协议字段节选，不能脱离第一阶段请求、历史及必填字段直接执行。它们都没有实际查询库存。

### 5.1 Chat Completions：函数嵌在 function 对象里

声明工具：

```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_inventory",
        "description": "按 SKU 查询库存",
        "parameters": {
          "type": "object",
          "properties": {"sku": {"type": "string"}},
          "required": ["sku"],
          "additionalProperties": false
        }
      }
    }
  ]
}
```

模型的 assistant 消息节选：

```json
{
  "role": "assistant",
  "content": null,
  "tool_calls": [
    {
      "id": "call_demo",
      "type": "function",
      "function": {"name": "get_inventory", "arguments": "{\"sku\":\"A100\"}"}
    }
  ]
}
```

续接时保留这条 assistant 消息，再添加：

```json
{"role": "tool", "tool_call_id": "call_demo", "content": "{\"stock\":12}"}
```

`arguments` 是 JSON 字符串，需要解析；`tool_call_id` 关联结果。`finish_reason:tool_calls` 表示模型在等工具，不是任务最终结束。[OpenAI 函数调用](https://developers.openai.com/api/docs/guides/function-calling)

### 5.2 Responses：函数调用是独立 Item

声明工具时，name、parameters 等位于工具对象本身，没有 Chat Completions 的 `function` 嵌套：

```json
{
  "tools": [
    {
      "type": "function",
      "name": "get_inventory",
      "description": "按 SKU 查询库存",
      "parameters": {
        "type": "object",
        "properties": {"sku": {"type": "string"}},
        "required": ["sku"],
        "additionalProperties": false
      }
    }
  ]
}
```

返回的 output Item 节选：

```json
{
  "type": "function_call",
  "id": "fc_demo",
  "call_id": "call_demo",
  "name": "get_inventory",
  "arguments": "{\"sku\":\"A100\"}"
}
```

如果第一轮保存了 response，可这样继续：

```json
{
  "model": "gpt-6-astra",
  "previous_response_id": "resp_tool_demo",
  "input": [{"type": "function_call_output", "call_id": "call_demo", "output": "{\"stock\":12}"}]
}
```

结果关联的是 `call_id`，不是 Item 的 `id`。若不保存，则由客户端重放必要 input / output Items；使用推理模型时还应保留要求回传的推理项。[函数调用](https://developers.openai.com/api/docs/guides/function-calling)、[Responses](https://developers.openai.com/api/reference/resources/responses/methods/create)

### 5.3 Messages：tool_use / tool_result 内容块

声明：

```json
{
  "tools": [
    {
      "name": "get_inventory",
      "description": "按 SKU 查询库存",
      "input_schema": {
        "type": "object",
        "properties": {"sku": {"type": "string"}},
        "required": ["sku"]
      }
    }
  ]
}
```

模型的 content 块：

```json
{"type": "tool_use", "id": "toolu_demo", "name": "get_inventory", "input": {"sku": "A100"}}
```

续接时保留 assistant 的完整 content，再添加 user 消息：

```json
{
  "role": "user",
  "content": [{"type": "tool_result", "tool_use_id": "toolu_demo", "content": "{\"stock\":12}"}]
}
```

参数 `input` 是对象；工具结果放在 `user` 的 `tool_result` 块，不是 `role:tool`。`stop_reason:tool_use` 表示交还控制权。[Claude 工具循环](https://platform.claude.com/docs/claude/docs/tool-use)

### 5.4 Interactions：function_call / function_result 步骤

声明格式为：

```json
{
  "tools": [
    {
      "type": "function",
      "name": "get_inventory",
      "description": "按 SKU 查询库存",
      "parameters": {
        "type": "object",
        "properties": {"sku": {"type": "string"}},
        "required": ["sku"]
      }
    }
  ]
}
```

返回 step：

```json
{"type": "function_call", "id": "fn_demo", "name": "get_inventory", "arguments": {"sku": "A100"}}
```

续接：

```json
{
  "model": "gemini-3.8-flash",
  "previous_interaction_id": "int_tool_demo",
  "input": [
    {
      "type": "function_result",
      "call_id": "fn_demo",
      "name": "get_inventory",
      "result": [{"type": "text", "text": "{\"stock\":12}"}]
    }
  ]
}
```

这里 `arguments` 是对象；`call_id` 引用 function_call step 的 `id`。不能使用 Responses 的 `previous_response_id` 或 `function_call_output`。[Interactions v1](https://ai.google.dev/api/interactions-api-v1)

### 5.5 generateContent：functionDeclarations / functionCall / functionResponse

声明：

```json
{
  "tools": [
    {
      "functionDeclarations": [
        {
          "name": "get_inventory",
          "description": "按 SKU 查询库存",
          "parameters": {
            "type": "object",
            "properties": {"sku": {"type": "string"}},
            "required": ["sku"]
          }
        }
      ]
    }
  ]
}
```

模型返回的 part：

```json
{"functionCall": {"name": "get_inventory", "args": {"sku": "A100"}}}
```

保留完整 model turn，再加入用户侧结果 turn：

```json
{
  "role": "user",
  "parts": [{"functionResponse": {"name": "get_inventory", "response": {"stock": 12}}}]
}
```

部分模型 / 调用方式还返回调用 ID 或 thoughtSignature；需要按模型规范原样保留，并关联对应调用。例子省略这些可选或模型相关字段，不代表可以在真实多轮调用中丢弃它们。[Gemini 函数调用](https://ai.google.dev/gemini-api/docs/function-calling)

### 5.6 谁实际执行工具

| 工具类型 | 通常由谁执行 | 例子 |
| --- | --- | --- |
| 应用声明的自定义函数 | 应用 / Agent runtime | 查企业库存、调用业务数据库 |
| 厂商定义 schema 的客户端工具 | 应用 / Agent runtime | Claude 的 Bash、文本编辑和 computer use 工具，执行环境仍由应用提供 |
| 服务商托管工具 | 服务商 | 服务端 web search、托管代码环境，按产品能力开放 |
| Claude Code 本地工具 | Claude Code runtime，在权限约束下执行 | 读文件、修改文件、运行命令 |
| MCP 工具 | MCP server，调用由 client / runtime 组织 | 企业系统连接器 |

Function calling 是模型生成结构化调用意图及接收结果的机制，不是自动具备执行任意函数的能力。托管工具也并非 Responses 独有：其他厂商的原生 API 和部分 Chat Completions 扩展同样可能提供。

这里要区分“厂商提供工具定义”和“厂商执行工具”。Claude 的一些客户端工具采用官方 schema，但仍由应用执行；server tools 才由 Anthropic 执行。Responses 与 Messages 都可以在启用服务端工具时，在一次接口请求内完成模型调用、工具执行和继续生成；遇到自定义函数调用仍需要应用回传结果，Messages 的 `pause_turn` 等情况也可能需要应用续接。[Claude 工具执行边界](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works)、[Claude server tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools)

Chat Completions 也不能一概理解为“所有工具都只由应用执行”：OpenAI 的指定搜索模型（如 `gpt-5-search-api`）通过 `web_search_options` 使用服务端搜索。是否托管执行要看工具和模型的实际契约；会话历史是否保存则是另一个维度，详见[调用契约与会话状态](protocol-contracts.md#43-以跨请求会话状态划分的两组协议)。[OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search)

## 6. 普通、流式、WebSocket、实时、后台与批量

### 6.1 普通 HTTP JSON

第三、四节大部分请求就是普通 HTTP：发一次请求，等待一次完整 JSON。优点是处理简单；对长输出，用户需要等到结果生成完成才能看到文本。

### 6.2 HTTP SSE 流式

Chat Completions、Responses、Messages 通常通过 `stream:true` 开启；Gemini generateContent 使用 `:streamGenerateContent?alt=sse` 路径；Interactions 也有流式事件。服务器响应 `Content-Type: text/event-stream`，连续发送事件，而不是每个 token 都发一个新的 HTTP 请求。

同样返回“4”，不同协议的流式帧节选如下。它们是流中的局部事件，省略了创建、完整结束和 usage 等其他事件。

Chat Completions：

```sse
data: {"id":"chatcmpl_demo","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"4"},"finish_reason":null}]}

data: {"id":"chatcmpl_demo","object":"chat.completion.chunk","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}

data: [DONE]
```

Responses：

```sse
event: response.output_text.delta
data: {"type":"response.output_text.delta","item_id":"msg_demo","output_index":0,"content_index":0,"delta":"4","sequence_number":3}
```

Messages：

```sse
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"4"}}
```

generateContent：

```sse
data: {"candidates":[{"content":{"role":"model","parts":[{"text":"4"}]}}]}
```

Interactions：

```sse
event: step.delta
data: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"4"}}
```

所以不能写一个“只取 `choices[0].delta.content`”的解析器，就认为覆盖所有流式模型。工具参数也可能分片发送，必须积累完成后再解析；结束原因、错误、usage 应按协议处理。[OpenAI SSE](https://developers.openai.com/api/docs/guides/streaming-responses)、[Claude SSE](https://platform.claude.com/docs/en/build-with-claude/streaming)、[Gemini 生成协议](https://ai.google.dev/api/generate-content)、[Interactions 事件](https://ai.google.dev/api/interactions-api-v1)

### 6.3 Responses WebSocket：保留生成协议，更换连接方式

OpenAI Responses 也支持 WebSocket 模式，建立连接后发送事件，body 与 Responses 创建参数相近。例如一帧：

```json
{
  "type": "response.create",
  "stream_id": "main",
  "model": "gpt-6-astra",
  "store": false,
  "input": [{"type": "message", "role": "user", "content": [{"type": "input_text", "text": "2+2 等于多少"}]}],
  "tools": []
}
```

收到的仍是 Responses 类型事件。连接可以用于连续的生成 / 工具循环，但不应据此把它叫作 Realtime 语音 API；两者的模型、会话与事件不同。WebSocket 模式不使用 HTTP 创建请求里的 `stream` / `background` 开关。[Responses WebSocket](https://developers.openai.com/api/docs/guides/websocket-mode)

### 6.4 实时双向：OpenAI Realtime

典型连接为 `wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1`，服务端连接用 Bearer 鉴权。下列每行表示单独发送的一帧事件：

```jsonl
{"type":"session.update","session":{"type":"realtime","instructions":"请简洁回答"}}
{"type":"input_audio_buffer.append","audio":"BASE64_PCM_AUDIO"}
{"type":"input_audio_buffer.commit"}
{"type":"response.create"}
```

这个例子假设应用显式提交音频并触发回答；若启用自动语音活动检测，触发流程可能由服务端承担，不应重复提交。实际还需按 session 指定音频编码等配置。

Realtime 的核心是持续会话与双向事件：输入音频、生成音频、文本、工具和打断，而不是一次 HTTP 请求的逐字输出。浏览器可以使用 WebRTC，电话系统可以使用 SIP；这三种连接方式也不是三套通用聊天 JSON 协议。[Realtime](https://developers.openai.com/api/docs/guides/realtime)、[WebSocket 事件](https://developers.openai.com/api/docs/guides/voice-websockets?voice-api=realtime)

### 6.5 实时双向：Gemini Live

Live WebSocket 地址为 `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent`，鉴权与所选部署方式另行配置。

第一帧 setup：

```json
{
  "setup": {
    "model": "models/YOUR_SUPPORTED_LIVE_MODEL",
    "generationConfig": {"responseModalities": ["AUDIO"]}
  }
}
```

收到 `setupComplete` 后发送文本输入的一帧：

```json
{
  "clientContent": {
    "turns": [{"role": "user", "parts": [{"text": "你好，请介绍一下自己"}]}],
    "turnComplete": true
  }
}
```

模型名故意使用占位符：Live 支持的模型与普通 generateContent 不同，需要选择当前可用 Live 模型。返回通过 `serverContent` 等消息承载音频 / 转录；不能按 `candidates` 或 OpenAI 的 `type:response...` 解析。每个客户端 JSON 帧应选择 setup、clientContent、realtimeInput、toolResponse 之一。[Live 协议](https://ai.google.dev/api/live)、[Live 能力](https://ai.google.dev/gemini-api/docs/live-api)

### 6.6 Background：提交后查询状态

适用于长生成任务，不要求一直保留最初 HTTP 连接。OpenAI 示例：

```http
POST https://api.openai.com/v1/responses
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "gpt-6-astra",
  "input": "分析这份较长的材料并给出报告",
  "background": true
}
```

服务先返回 response ID 与进行中状态；之后通过 `GET /v1/responses/{response_id}` 查询，或按支持的事件机制接收完成通知。它依然是 Responses schema，只是执行生命周期不同。当前文档允许后台请求使用 `store:false`，但为执行与轮询仍会临时保存响应；这不同于完全不落盘，保存期还受项目数据设置影响。[Background](https://developers.openai.com/api/docs/guides/background)

### 6.7 Batch：把许多独立请求排队执行

批量文件中一行就是一个请求。示例 JSONL：

```jsonl
{"custom_id":"math_01","method":"POST","url":"/v1/responses","body":{"model":"gpt-6-astra","input":"2+2 等于多少，只返回结果"}}
{"custom_id":"math_02","method":"POST","url":"/v1/responses","body":{"model":"gpt-6-astra","input":"3+3 等于多少，只返回结果"}}
```

先上传文件得到 file ID，再创建批次：

```http
POST https://api.openai.com/v1/batches
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "input_file_id": "file_demo",
  "endpoint": "/v1/responses",
  "completion_window": "24h"
}
```

结果节选：

```jsonl
{"custom_id":"math_01","response":{"status_code":200,"body":{"id":"resp_batch_demo","output":[{"type":"message","role":"assistant","content":[{"type":"output_text","text":"4"}]}]}},"error":null}
```

Batch 是离线调度格式，内部 `body` 仍使用目标模型协议。结果顺序不保证等于输入顺序，应按 `custom_id` 对齐。它适合离线抽取、评测和大规模处理，不适合需要即时反馈的聊天。[Batch 协议](https://developers.openai.com/api/docs/guides/batch)

## 7. Claude Code 的“API”到底是哪一层

### 7.1 Claude Code 调模型时：通常是 Messages

Claude Code 是一个管理上下文与工具执行的 Agent runtime。其直连 Anthropic / Messages 网关路径使用 `/v1/messages`，即第三节的 Messages 格式；它在上层决定何时读文件、执行工具、回传结果及继续调用。

官方网关兼容文档还区分：

| 后端 | Claude Code 使用的路径 / 协议 | 说明 |
| --- | --- | --- |
| Anthropic / Messages 网关 | `/v1/messages`，可选 token counting | Messages headers 与内容块 |
| AWS Bedrock 模式 | `/model/{model}/invoke`、`invoke-with-response-stream` 等 | Bedrock InvokeModel 包装中的 Claude body；不能直接说它使用 Converse |
| Google Cloud 模式 | `:rawPredict`、`:streamRawPredict` | 云平台身份及包装中的 Claude body；不是 Gemini generateContent |

因此，Claude Code 支持多个基础设施后端，并不等于它可以直接把任何 Chat Completions URL 当成原生入口。国内厂商提供的 Messages 兼容接入是这些厂商的兼容承诺，需要单独核对参数与工具行为。[Claude Code 网关协议](https://code.claude.com/docs/en/llm-gateway-protocol)

### 7.2 应用调用 Claude Code：CLI + JSON / JSONL

命令格式示例，仅用于说明，本研究没有运行：

```bash
claude -p "解释递归，用三句话回答" --output-format stream-json --verbose --include-partial-messages
```

stdout 的 JSONL 事件节选：

```jsonl
{"type":"system","subtype":"init","session_id":"code_session_demo"}
{"type":"stream_event","session_id":"code_session_demo","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"递归是函数调用自身。"}}}
{"type":"result","subtype":"success","session_id":"code_session_demo","is_error":false,"result":"递归是函数调用自身。它将问题拆成较小的同类问题。必须设置终止条件。"}
```

这是本地进程协议：启动 CLI，写 stdin / 读 stdout，根据 session 和事件组织工作。`--output-format text` 是纯文本，`json` 是最终结果包装，`stream-json` 是逐行事件。这里的 `json` 不等于强制模型答案本身符合某个业务 JSON Schema。[Headless / CLI](https://code.claude.com/docs/en/headless)

### 7.3 应用调用 Claude Agent SDK：得到运行时消息

Python 形状示例，仅展示接口：

```python
import asyncio
from claude_agent_sdk import query, ClaudeAgentOptions

async def main():
    async for message in query(
        prompt="读取 README.md 并概括项目用途",
        options=ClaudeAgentOptions(allowed_tools=["Read"], max_turns=3),
    ):
        print(message)

asyncio.run(main())
```

SDK 包含 Agent 循环、工具、会话和权限配置，消息对象也可能是系统、assistant、工具过程或最终结果。它与 `anthropic.messages.create(...)` 的基础 API client SDK 不同：后者负责请求模型，前者负责运行 Agent。允许使用某工具、真实授权与执行成功也应分别判断。[Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)

## 8. 托管 Agent API：请求一个执行过程

### 8.1 OpenAI Agents API

这是研究日官方文档中的 beta 接口，不能与 Responses API 或本地 Agents SDK 混称。

```http
POST https://api.openai.com/v1/agents/sessions
Authorization: Bearer YOUR_API_KEY
OpenAI-Beta: agents=v1
Content-Type: application/json

{
  "agent": {"model": "gpt-6-astra", "instructions": "读取文件并报告实际发现"},
  "environment": {"type": "openai_hosted"},
  "input": "检查当前目录，列出项目入口文件",
  "stream": true
}
```

输入中除了模型，还有执行环境和任务；输出是会话、执行事件与结果。托管 runtime 可以组织多轮模型调用和工具执行，而不是把文件检查伪装成一次普通文本回答。示例会创建托管环境，若真实执行会产生相应资源与费用，本研究未调用。完成事件也不意味着所有工具都成功，需要检查具体结果。[Agents 快速开始](https://developers.openai.com/api/docs/guides/agents-api/quickstart)

### 8.2 Anthropic Managed Agents

以下假设已经创建 Agent / 环境 / 会话，向现有会话发消息：

```http
POST https://api.anthropic.com/v1/sessions/SESSION_ID/events
x-api-key: YOUR_API_KEY
anthropic-version: 2023-06-01
anthropic-beta: managed-agents-2026-04-01
Content-Type: application/json

{
  "events": [
    {"type": "user.message", "content": [{"type": "text", "text": "检查项目入口并报告结果"}]}
  ]
}
```

通过 `GET /v1/sessions/{session_id}/events/stream` 读取运行事件，也可取回已保存的事件。续接时先开启事件流再发输入，可减少遗漏早期事件的风险。

区别在于请求操作的是持久 Agent session，运行时负责执行过程；它不是 `/v1/messages` 一次推理的等价替代，也不是在用户电脑上运行 Claude Code CLI。[Managed Agents 事件](https://platform.claude.com/docs/en/managed-agents/events-and-streaming)、[事件接口](https://platform.claude.com/docs/en/api/beta/sessions/events)

## 9. 关键差异与容易误判的地方

### 9.1 五个通用协议的对应字段

| 维度 | Chat Completions | Responses | Messages | Interactions | generateContent |
| --- | --- | --- | --- | --- | --- |
| 主要输入 | `messages` | `input` | `messages` | `input` | `contents` |
| 系统指令 | system / developer 消息，按模型 | `instructions` 或相应消息 Item | 顶层 `system` | `system_instruction` | `systemInstruction` |
| 普通回答 | `choices[].message` | `output` 中 message Item 的 content | `content` 块 | `steps` 中 model_output 的 content | `candidates[].content.parts` |
| 模型回答角色 | assistant | assistant | assistant | 由 step 类型表达 | model |
| 服务端续接 | 通常客户端重传历史 | `previous_response_id` / conversation，可不用 | 基础接口客户端重传历史 | `previous_interaction_id`，可不用 | 基础接口客户端提交 contents |
| 函数声明 | `tools[].function.parameters` | `tools[].parameters` | `tools[].input_schema` | function tool 的 parameters | `functionDeclarations[].parameters` |
| 调用参数 | arguments JSON 字符串 | arguments JSON 字符串 | input 对象 | arguments 对象 | args 对象 |
| 工具返回 | role:tool | function_call_output Item | user 的 tool_result 块 | function_result step | functionResponse part |
| 完成 / 停止 | `finish_reason` | response / Item status、事件 | `stop_reason` | interaction status、步骤 / 事件 | `finishReason` |
| token 统计 | prompt / completion tokens | input / output tokens | input / output，缓存等另列 | total_usage 等原生统计 | usageMetadata，camelCase |

表格是协议层对应关系，不表示不同厂商、模型的功能或计费口径相同。尤其不能直接把各家的“total tokens”拿来做同口径效果或成本比较。

### 9.2 兼容到哪一层，需要逐层判断

| 层级 | 验证内容 | 典型风险 |
| --- | --- | --- |
| 路径与鉴权 | endpoint、key、region、工作区、部署名 | 仅改 base_url 仍然失败 |
| 基础格式 | messages / input、role、response 包装 | 字段类似但返回读取路径不同 |
| 工具与流式 | 参数 schema、调用 ID、分片、结束事件 | 能聊天但 Agent 工具循环失败 |
| 原生能力 | thinking、缓存、structured output、媒体、托管工具 | 参数被忽略或降级 |
| 运行语义 | 状态存储、恢复、错误、限流与 usage | 会话恢复或费用统计不正确 |

“OpenAI-compatible”是兼容目标的声明，不是统一认证标准。例如 DeepSeek 的 Anthropic 兼容文档明确列出部分字段忽略或支持范围差异；腾讯 TokenHub 也提示不同模型的参数和事件差异。实际接入应针对选定模型核对，而不是只检查 hello world。[DeepSeek 边界](https://api-docs.deepseek.com/guides/anthropic_api/)、[TokenHub 边界](https://intl.cloud.tencent.com/zh/document/product/1300/80632)

### 9.3 存储、缓存、上下文与记忆不同

服务端保存 response / interaction，可以让后续通过 ID 引用历史；prompt cache 是复用前缀计算；上下文窗口决定每次模型能看多少信息；Agent 的“记忆”通常还需要应用维护摘要、数据库或检索。它们不是同一个功能。

使用 ID 续接，不应理解为无限上下文或历史 token 不再计费。应用仍需管理上下文裁剪、压缩与账单，并遵循服务商的存储设置和数据保留规则。[OpenAI 状态](https://developers.openai.com/api/docs/guides/conversation-state)、[Google 交互状态](https://ai.google.dev/gemini-api/docs/interactions-overview)

### 9.4 输出 JSON 与 API body 的 JSON 不同

HTTP 请求 body 是 JSON，只表示协议编码方式。模型自然语言回答恰好是 JSON、JSON mode，以及按 JSON Schema 约束的 structured output，是不同保证级别。字段位置也不同：Chat Completions 使用 response_format 类配置，Responses 使用 text.format 类配置，Gemini、Claude 按各自接口与模型提供对应能力；不能直接复制同一配置到所有兼容厂商。

### 9.5 推理内容不能随意扁平化

不同协议可能包含 reasoning Item、thinking 块、签名或加密内容。有些只提供摘要，不提供完整内部推理。适配层如果只保留可见 text，会丢失后续工具调用所需的原生状态；应把不可解释的签名 / opaque 字段作为原生协议数据保存，而不是编造统一的“思维链”文本。[Claude 原生消息](https://platform.claude.com/docs/en/api/messages/create)、[Gemini 工具调用](https://ai.google.dev/gemini-api/docs/function-calling)、[OpenAI 函数循环](https://developers.openai.com/api/docs/guides/function-calling)

## 10. 专用接口、MCP 与历史格式如何归类

### 10.1 Decisions：专门作判断，不是通用聊天替代

研究日 OpenAI 新增的 Decisions API 为 public beta，官方定位是判断 / 选择 / 打分。示例：

```http
POST https://api.openai.com/v1/decisions
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{
  "model": "gpt-6-luna",
  "input": "我要取消订阅",
  "questions": [
    {"type": "predicate", "name": "cancel_request", "instructions": "用户是否要求取消订阅？"}
  ]
}
```

返回节选：

```json
{"answers": [{"type": "predicate", "name": "cancel_request", "probability": 0.98}]}
```

其返回重点是判断结果 / 概率，不是 assistant 对话消息。本报告未测准确率、概率校准或性能。[Decisions 文档](https://developers.openai.com/api/docs/guides/decisions)

### 10.2 Embeddings、图像、转写和语音合成

这些是专用任务 API 家族，与通用对话协议的主要差别是任务和返回数据类型。下面各取一个官方入口示范，没有实际执行。

Embeddings 输入文本，输出浮点向量：

```http
POST https://api.openai.com/v1/embeddings
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{"model": "text-embedding-3-small", "input": "工业设备维护"}
```

返回节选中的向量只保留三个示意值，不是实际维度或结果：

```json
{"data": [{"object": "embedding", "index": 0, "embedding": [0.12, -0.08, 0.03]}]}
```

用于检索、相似度等，不能将这个返回直接当成自然语言回答。[Embeddings](https://developers.openai.com/api/docs/guides/embeddings)

Images 输入提示词，输出图像资源 / 编码：

```http
POST https://api.openai.com/v1/images/generations
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{"model": "gpt-image-2.5-sunburst", "prompt": "一张工业设备维护流程插画"}
```

返回节选：

```json
{"data": [{"b64_json": "BASE64_IMAGE_DATA"}]}
```

图像编辑还可以需要文件上传，部分接口可以返回 URL。多模态聊天也可以在 Messages / Responses / generateContent 中带图片；理解图片与生成图片是不同任务。[Images](https://developers.openai.com/api/docs/guides/image-generation)

Transcription 上传音频文件，输出文字。下面展示 multipart 请求的形状，实际边界及二进制文件需由 HTTP 客户端正确编码：

```text
POST https://api.openai.com/v1/audio/transcriptions
Authorization: Bearer YOUR_API_KEY
Content-Type: multipart/form-data; boundary=example_boundary

--example_boundary
Content-Disposition: form-data; name="model"

gpt-transcribe
--example_boundary
Content-Disposition: form-data; name="file"; filename="audio.wav"
Content-Type: audio/wav

[音频二进制数据]
--example_boundary--
```

返回节选：

```json
{"text": "今天检查设备运行情况。", "languages": [{"code": "zh"}]}
```

这与 Realtime 双向语音会话不同，它处理一个上传文件；接口也可提供转写流式能力。[Transcription](https://developers.openai.com/api/docs/guides/speech-to-text)

Speech 输入文字，返回音频字节：

```http
POST https://api.openai.com/v1/audio/speech
Authorization: Bearer YOUR_API_KEY
Content-Type: application/json

{"model": "gpt-4o-mini-tts", "input": "设备检查已完成。", "voice": "coral", "response_format": "mp3"}
```

这里响应是 MP3 音频，不是 `choices` / `output` 的聊天 JSON。服务端也可以按所选模式流式返回音频。[Speech](https://developers.openai.com/api/docs/guides/text-to-speech)

这些代表性例子补充了专用任务的主要形状，不穷举每个厂商的所有媒体端点。

### 10.3 MCP：Agent 调工具的协议

MCP 工具调用示例：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {"name": "get_inventory", "arguments": {"sku": "A100"}}
}
```

结果：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {"content": [{"type": "text", "text": "{\"stock\":12}"}], "isError": false}
}
```

MCP 使用 JSON-RPC 管理工具等资源，是 Agent / client 与工具服务的协议；模型推理仍需要上文某种 API。A2A 则属于 Agent 间协作层。它们都不应与 Responses / Messages 放进同一层作互斥选项。[MCP tools 规范，2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)

### 10.4 旧 Completions 与 Assistants

旧 Completions 使用 `prompt` 而不是消息数组。其历史 body 形状示意如下，模型用占位符，不表示某个旧模型仍可调用：

```json
{"model": "YOUR_LEGACY_COMPLETION_MODEL", "prompt": "2+2=", "max_tokens": 8}
```

返回节选：

```json
{"choices": [{"index": 0, "text": "4", "finish_reason": "stop"}]}
```

它与 Chat Completions 有区别，但不应作为今天新建多轮 Agent 的默认选项。Assistants 则属于旧的有状态助手 / thread / run 层；OpenAI 官方记录其已于 2026-08-26 关闭，当前应研究 Responses / Conversations 或新的 Agent 接口，而不是按旧教程新建 Assistants 集成。[旧 Completions 协议](https://developers.openai.com/api/reference/resources/completions/methods/create)、[关闭记录](https://developers.openai.com/api/docs/changelog)

## 11. 按需求选择

以下为简要矩阵；详细优缺点、原生与外部集成的区别及反例，见[Agent 能力与取舍比较](agent-capabilities.md)。

| 需求 | 优先考虑 | 选择条件与代价 |
| --- | --- | --- |
| 接很多国内外模型，主要是文本及基础函数调用 | Chat Completions 兼容入口 | 生态覆盖广；必须保留厂商扩展与能力检测 |
| 围绕 OpenAI 新能力构建应用 | Responses | 原生事件、工具与状态更统一；按模型确认支持 |
| 保留 Claude 原生工具 / 推理语义 | Messages | 内容块与工具循环需要专门适配 |
| Gemini 新项目、多轮交互与步骤管理 | Interactions | 按官方当前推荐；先核对与旧接口的能力覆盖 |
| 已有 Gemini 集成或依赖 generateContent 特定功能 | generateContent | 仍受支持；不用仅因名称旧就立即重写 |
| 要一个能读文件、执行工具的本地 Agent | Claude Agent SDK / Claude Code CLI | 复用 runtime；接受工具、权限、会话及运行依赖 |
| 要服务商托管的持续 Agent 会话与执行环境 | Agents / Managed Agents | 关注 beta 契约、环境资源、事件恢复及执行结果 |
| AWS 内部统一多模型及云身份治理 | Bedrock Converse 或合适兼容入口 | 按所选模型、区域、平台能力选择，不假设全覆盖 |
| 即时语音、打断、边说边听 | Realtime / Gemini Live | 处理音频、双向会话、连接与事件生命周期 |
| 长任务，稍后取结果 | Background | 管理任务 ID、存储与终态 |
| 离线批量抽取或评测 | Batch | 按 custom_id 对齐，不提供即时聊天体验 |

如果要自己实现统一适配层，建议抽象“输入消息 / 媒体块、工具定义、调用及结果、增量事件、停止原因、usage、可选会话引用”；同时保留厂商原生字段。仅抽象一个 `send(messages) → string`，可以覆盖简单问答，却会损失工具、媒体、推理状态与恢复能力。这是根据协议差异作出的工程建议，不是某个官方统一标准。

## 12. 证据与验证边界

| 类别 | 本次完成情况 |
| --- | --- |
| 官方声明 | 查询国内外厂商官方 API 参考、迁移及集成文档；引用就近放置 |
| 协议核对 | 对比 endpoint、鉴权形状、输入 / 输出、工具回传、流式事件及运行时层次 |
| 实际验证 | 本地检查报告中 JSON / JSONL / SSE data 与 HTTP JSON body 的语法、Markdown 链接及索引；没有付费模型请求或 Agent 运行 |
| 分析推断 | 五个通用协议家族的分类、适配层建议与场景选择矩阵 |
| 未确认 | 用户具体账户、地域、模型权限、完整功能兼容、延迟、价格与实际工具执行效果 |

DeepSeek Responses 及部分国内动态文档页面以官方搜索可见内容辅助确认，正文抓取受限；没有把这部分标为实际调用验证。报告不是严格的“所有端点清单”，新增 / beta 能力可能变更；落地接入前应重新核对所选入口的版本、模型与参数表。

[返回比较索引](../INDEX.md)
