---
title: "MCP 与 Agent Skills：从原理到上下文加载"
pubDatetime: 2026-10-21T16:33:28+08:00
description: "MCP 让 Agent 宿主以标准协议发现和访问外部能力；Skill 把完成某类任务的方法、规则、参考资料和可选脚本组织成可按需加载的包。两者通常互补：MCP 提供“如何取得数据、执行操作”的接口，Skill 提供“为了这个目标该怎样使用这些能力”的流程。"
tags: ["comparison"]
---

# MCP 与 Agent Skills：从原理到上下文加载

MCP 让 Agent 宿主以标准协议发现和访问外部能力；Skill 把完成某类任务的方法、规则、参考资料和可选脚本组织成可按需加载的包。两者通常互补：MCP 提供“如何取得数据、执行操作”的接口，Skill 提供“为了这个目标该怎样使用这些能力”的流程。

但不能把区别简化成“一个是代码，一个是提示词”：MCP 也能提供提示模板和说明，Skill 也能携带可执行脚本。真正的边界是 **能力交换协议** 与 **任务知识 / 工作流包**。两者都依靠 Agent 宿主执行；都不会因为安装了就改变模型权重或自动获得权限。

阅读路径：[架构图与逐步上下文示例](assets/architecture.html) → 第 3 节 MCP 实例 → 第 4 节 Skill 实例 → 第 5 节上下文快照。附件包含[可运行例子](examples/README.md)、[真实协议报文](examples/wire-transcript.json)、[五份上下文教学快照](examples/context-snapshots/manifest.json)和[源码证据](evidence.md)。

## 1. 研究对象、版本与证据边界

| 项目 | 本次范围 |
| --- | --- |
| 研究日期 | 2026-10-13 |
| 研究问题 | MCP / Skill 分别是什么、谁执行、怎样进入模型上下文、如何组合、什么时候需要谁 |
| Skill 的含义 | 采用 `SKILL.md` 的 Agent Skills 开放格式；不是所有框架里名为 skill 的任意函数 |
| 候选关系 | 不同层级、部分能力重叠、常见组合；不做二选一排名 |
| MCP 规范 | 固定 `2026-07-28` 版本；单独说明 `2025-11-25` 及更早版本的初始化区别 |
| Skills 规范 | 2026-10-13 实际读取的 [Agent Skills 规范](https://agentskills.io/specification)和客户端集成指南；网站未提供本报告使用的日期版协议号 |
| 具体宿主实现 | 公开 `openai/codex` 固定 commit `82e70121f86bc1f6fea7f2bb7bbc169d259b3c6b`；10 个直接相关文件本次与官方原文逐字节比对一致 |
| 运行验证 | 原创、虚构订单例子；本地 Python stdio 服务和脚本实际执行；16 项断言场景 |
| 未执行 | 无真实模型调用、无真实 ERP、无安装新 Skill / MCP、无真实桌面请求抓包、无生产性能评测 |

全文使用三种层次：规范定义说明通用契约；固定源码说明一种宿主的实现；教学示例说明可观察的数据流。源码不是当前安装桌面应用的二进制证明，协议示例也不是桌面产品兼容性认证。

## 2. 先把模型、Agent 宿主和上下文分清

可以把模型看作负责理解任务、决定下一步和组织答案的推理组件，把 Agent 宿主看作负责读文件、管理工具、执行调用和维护会话的程序。Codex、Claude Code 或自己写的 Agent 应用都可以承担宿主角色。

模型通常不直接读取本机目录，也不直接打开数据库连接。宿主把信息交给模型；模型生成工具调用；宿主执行后，把结果交回模型继续处理。这是一个有反馈的循环。[模型函数调用说明](https://developers.openai.com/api/docs/guides/function-calling)

```mermaid
flowchart LR
    S[Skill 文件与资料] -->|发现目录 / 按需读取| H[Agent 宿主]
    H -->|指令、工具定义、历史与结果| M[模型]
    M -->|工具调用请求| H
    H <-->|MCP client / JSON-RPC| C[MCP server]
    C <-->|API / 查询 / 本地操作| B[业务系统或数据]
```

图把宿主内部的模型接口、MCP client、读文件工具合并表示；完整返回路径与模型可见内容见 [HTML 图](assets/architecture.html)。图未展开认证、缓存、流式通知和部署设施。

### 2.1 “Agent 上下文”至少有三个不同含义

| 所在位置 | 例子 | 模型本轮是否一定看见 |
| --- | --- | --- |
| 磁盘 / 外部系统 | `SKILL.md`、脚本源码、数据库、MCP 服务代码 | 否，存在不等于已读取 |
| 宿主运行时 | MCP 地址、连接、认证状态、工具注册表、文件路径、原始响应 | 否，宿主会选择和转换 |
| 发给模型的输入 | 指令、用户任务、已暴露工具定义、已加载资料、工具结果、多模态内容 | 是，但仍受当前窗口、截断和接口行为限制 |

本报告中“加载到 Agent Context”主要指第三行。接口可能用 `messages`，也可能把指令、`input` 和 `tools` 分别传输；它不必是一整段 system prompt。Codex 的固定源码中，模型 `Prompt` 就把 `input`、`tools` 和 `base_instructions` 分开保存。[源码 C1](evidence.md#c1)

由此可以判断：连接了一个包含百万条订单的 MCP 服务，并不表示百万条订单都进入了模型；安装了 100 个 Skill，也不表示 100 份正文、脚本和资料已经全部进入模型。

## 3. 一个 MCP 的完整例子：订单查询服务

### 3.1 “一个 MCP”通常指什么

严格说 MCP 是 Model Context Protocol。日常说“装一个 MCP”，通常是指配置或连接一个 MCP server。这个服务可以暴露一个或多个工具，还可以提供资源和提示模板。

| 名称 | 职责 | 本例 |
| --- | --- | --- |
| Host | 管理模型、会话、工具与权限 | 教学 Agent 宿主 |
| Client | 宿主里的 MCP 协议适配组件 | 发送 `tools/list` / `tools/call` 的代码 |
| Server | 按 MCP 契约提供能力的程序 | `order_server.py` |
| Tool | 一个可调用动作 | `get_order(order_id)` |
| 底层系统 | 服务实际操作的数据来源 | 虚构订单；实际产品中可以是 ERP API |

服务可以是本地子进程，也可以是远程服务。MCP 定义客户端—服务端如何交换能力与数据，不规定业务 API 必须怎么写，也不规定宿主如何管理模型上下文。[官方架构](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture)

### 3.2 服务内部真正执行的事情

完整可执行文件见 [order_server.py](examples/order_server.py)。它用 Python 标准库实现教学所需的协议子集，核心业务等价于：

```python
def get_order(order_id):
    if order_id == "PO-1042":
        return {
            "order_id": "PO-1042",
            "supplier": "示例精密制造厂",
            "promised_date": "2026-10-10",
            "expected_date": "2026-10-17",
            "status": "manufacturing",
            "updated_at": "2026-10-13T09:00:00+08:00",
            "source": "fictional-fixture"
        }
    return {"error": "ORDER_NOT_FOUND"}
```

服务没有自动把这段实现代码交给模型。实际 ERP 版本可以在函数内部做授权检查和 API 查询，模型通常仍然只看到对外契约和返回结果。

### 3.3 第一步：宿主发现服务及工具

本例用 stdio：宿主启动本地 Python 子进程，每行通过标准输入写入一条 JSON-RPC 消息，并从标准输出读响应。日志必须走 stderr，不能混进协议输出。不需要 HTTP 监听端口。[stdio 规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)

在本次 `2026-07-28` 规范中，请求携带协议版本和客户端能力。宿主可先调用 `server/discover` 查询支持版本与能力；服务必须实现该方法，客户端不必把它当作每次调用前的握手。[发现规范](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)

接着调用 `tools/list`，本例请求为：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "teaching-host", "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

返回中的一个工具定义：

```json
{
  "name": "get_order",
  "description": "按订单号读取约定交付日、预计交付日、状态及更新时间；只读，不判断风险。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "order_id": {"type": "string", "description": "订单号，例如 PO-1042"}
    },
    "required": ["order_id"],
    "additionalProperties": false
  },
  "annotations": {"readOnlyHint": true}
}
```

这些字段回答“工具叫什么、什么时候用、参数怎么填”。它们不是订单数据。`readOnlyHint` 是工具声明的提示，不是能禁止写操作的安全机制。[Tools 规范](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)

### 3.4 第二步：宿主把工具转成模型认识的形式

本例采用 Responses 风格，宿主把服务工具映射为：

```json
{
  "type": "function",
  "name": "orders_get_order",
  "description": "按订单号读取约定交付日、预计交付日、状态及更新时间；只读，不判断风险。",
  "parameters": {
    "type": "object",
    "properties": {
      "order_id": {"type": "string", "description": "订单号，例如 PO-1042"}
    },
    "required": ["order_id"],
    "additionalProperties": false
  }
}
```

注意两层命名：服务原名为 `get_order`，模型所见名字为 `orders_get_order`，宿主保存二者的路由映射。其他宿主可能用 `mcp__orders__get_order`、命名空间或代码模式调用入口；这些外观不由 MCP 统一规定。

Codex 的直接实现确实会解析 MCP 工具 schema，再转换成模型接口的工具定义；还存在延迟暴露路径。[源码 C4–C5](evidence.md#c4)

### 3.5 第三步：模型提出工具调用，宿主发出 MCP 请求

用户说：“查询 PO-1042”。模型可生成以下调用对象，参数是 JSON 字符串：

```json
{
  "type": "function_call",
  "call_id": "call_order",
  "name": "orders_get_order",
  "arguments": "{\"order_id\":\"PO-1042\"}"
}
```

这还不是工具执行结果。宿主执行权限检查并找到对应服务，将它转换成 MCP 报文：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "get_order",
    "arguments": {"order_id": "PO-1042"},
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "teaching-host", "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

这里有两个独立的关联 ID：`call_order` 属于模型工具调用，数字 `3` 属于客户端—MCP 服务请求。宿主负责关联，它们不必相同。模型通常不用自行组装 `jsonrpc`、协议版本或网络认证头。[函数调用说明](https://developers.openai.com/api/docs/guides/function-calling)、[MCP 基础字段](https://modelcontextprotocol.io/specification/2026-07-28/basic)

### 3.6 第四步：返回业务数据，再进入模型上下文

实际响应可在 [wire-transcript.json](examples/wire-transcript.json) 中查看。其结构为：

```text
JSON-RPC result
  resultType: complete
  content: [{type: text, text: 订单 JSON 的字符串形式}]
  structuredContent: {order_id: PO-1042, promised_date: 2026-10-10, ...}
  isError: false
```

本例宿主选择 `structuredContent`，序列化后送回模型：

```json
{
  "type": "function_call_output",
  "call_id": "call_order",
  "output": "{\"order_id\":\"PO-1042\",\"promised_date\":\"2026-10-10\",\"expected_date\":\"2026-10-17\",\"status\":\"manufacturing\"}"
}
```

为了可读，这一段节选省略了 supplier、更新时间及来源；完整教学快照保留所有字段。宿主也可以保留原始内容块、附带图片、截断长结果或把文件转成引用。因此不能把 MCP wire response 与模型所见 tool output 当成同一个对象。Codex 源码有结果处理、模态适配及截断逻辑。[源码 C6](evidence.md#c6)

### 3.7 MCP 不只有 Tools

| 原语 | 用途 | 同一订单系统中的例子 | 内容何时进入上下文 |
| --- | --- | --- | --- |
| Tools | 调用功能、查询或计算 | `get_order(order_id)` | 工具定义被宿主暴露；调用结果随后加入 |
| Resources | 通过 URI 提供可读取内容 | `orders://policies/delivery` 对应交期规则文档 | 宿主选中并 `resources/read`，再决定注入内容 |
| Prompts | 参数化的提示模板 | `review_order(order_id)` 返回分析该订单的提示消息 | 用户 / 宿主选择，`prompts/get` 后加入 |

Resources 的列表或 URI 不是正文；Prompts 的模板也不是独立运行的 Agent。官方交互模型常把工具称为模型控制、资源称为应用控制、提示模板称为用户控制，但宿主有实现空间；不是三条不可变的界面规则。[Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)、[Prompts](https://modelcontextprotocol.io/specification/2026-07-28/server/prompts)

MCP 还允许服务发现结果携带自然语言 `instructions`。所以“只有 Skill 才能给模型指令”不成立；区别在于交付契约、组织方式及工作流复用，而非是否包含文字。[Discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)

## 4. 一个 Skill 的完整例子：订单延期风险分析

### 4.1 Skill 是一个怎样的包

```text
order-risk-review/
├── SKILL.md
├── references/
│   └── risk-policy.md
└── scripts/
    └── calculate_risk.py
```

`SKILL.md` 是必需入口，YAML frontmatter 至少有 `name` 与 `description`。引用资料、脚本和模板等为可选附件；目录名应与 skill 名相符。本例文件见 [完整 Skill](examples/order-risk-review/SKILL.md)。[格式规范](https://agentskills.io/specification)

以下是便于讲解的节选，完整附件还包含订单不存在、数据缺失、工具不可用时的处理：

```markdown
---
name: order-risk-review
description: 分析采购订单的预计延期风险；用户询问订单是否可能延期、延期天数或跟进建议时使用。
---

# 订单延期风险分析

1. 确认订单号，未提供时向用户询问。
2. 确定数据来源：用户给的数据，或可用订单查询工具。
3. 读取 references/risk-policy.md。
4. 取得订单数据，用 scripts/calculate_risk.py 计算延期天数与风险级别。
5. 输出结论、日期证据、来源、建议与不确定性。
6. 未获额外授权时，不修改订单、不发送消息。
```

`description` 主要帮助“发现适用技能”；正文规定“选中后怎么做”。写着 `scripts/calculate_risk.py` 并不会自动启动这个程序，也不会注册一个同名模型工具。Agent 仍需要现有的文件读取、进程执行或其他宿主能力。

### 4.2 第一层：先把技能目录给模型

一个自建宿主可以把目录加入 developer / system 指令；也可以放进专用激活工具的描述里。以下 XML 是教学宿主选择的格式：

```xml
<available_skills>
  <skill>
    <name>order-risk-review</name>
    <description>分析采购订单的预计延期风险；询问延期天数或跟进建议时使用。</description>
    <location>/demo/skills/order-risk-review/SKILL.md</location>
  </skill>
</available_skills>
```

这时模型知道“存在这样一套流程”和“去哪里读取”，尚不知道具体评级规则。XML 不是 Skills 规范强制的序列化；JSON、Markdown 列表或宿主专有片段也可以。[客户端集成指南](https://agentskills.io/client-implementation/adding-skills-support)

### 4.3 第二层：任务匹配后读取完整正文

用户明确选择技能，或模型根据任务与简介判断需要它。隐式匹配通常依靠模型理解，不等于必然执行关键词正则，也不要求安装一个独立“技能分类模型”。

教学宿主通过已有 `read_file` 工具加载：

```text
模型工具调用：read_file({path: "/demo/skills/order-risk-review/SKILL.md"})
宿主执行：读取文件
工具返回：完整 SKILL.md 文本
下一次模型请求：历史 + 这次调用 + SKILL.md 文本
```

正文中的流程此时才能影响后续执行。另一类宿主会在显式选择时自行读取，再生成专门的 skill 消息；有些会提供 `activate_skill`。这些都是加载方式，不能把某一种称为唯一标准。[集成指南](https://agentskills.io/client-implementation/adding-skills-support)

### 4.4 第三层：按当前步骤读参考资料，执行脚本

本例读到的 `risk-policy.md` 规定：

```text
预计延期天数 = max(0, 预计交付日 − 约定交付日)
0 天：低；1–6 天：中；7 天及以上：高。
日期缺失或订单已关闭 / 已交付：未知。
```

这些是本报告为说明机制设计的业务规则，不是 MCP / Skills 标准或行业统一评级。读取该文件才把细则加入模型上下文；目录中存在其他资料时，无需全部读取。

然后宿主通过进程工具运行脚本：

```text
run_python(
  path = "/demo/skills/order-risk-review/scripts/calculate_risk.py",
  stdin = 查询得到的订单 JSON
)
```

实际结果为：

```json
{
  "order_id": "PO-1042",
  "expected_delay_days": 7,
  "risk": "high",
  "policy_version": "demo-v1"
}
```

这一步执行了 Python 代码，但没有把 Python 源码自动塞进模型上下文。模型只需知道脚本的路径、用途、输入方式，再看到运行结果；如果需要审查、修复或理解代码，才另外读取源码。命令输出、输入参数和结果依然会占上下文，不能说“脚本完全不消耗 token”。[Agent Skills 概览](https://agentskills.io/home)

### 4.5 为什么 Skill 有用，为什么又不能保证必然执行

同一条业务流程不必每次由用户重新描述；团队可以对触发条件、检查步骤、模板和脚本进行版本管理。按需加载减少了无关正文占用，但技能目录本身仍有成本。

Skill 中的自然语言步骤由模型解释，执行顺序、遗漏和隐式触发仍可能受模型、描述质量、上下文与宿主影响。如果某条规则必须强制执行，例如“无权限不能查此订单”“超过金额阈值必须审批”，需要写入服务授权、宿主准入或确定性工作流。脚本能固定它所实现的计算，并不能强制模型一定调用脚本。

## 5. 把两者放在一起：每轮上下文到底增加什么

用户任务：**“帮我分析 PO-1042 的延期风险，并给出跟进建议。”**

本表描述附件的教学宿主。目录与工具直接暴露；没有使用工具延迟搜索。

| 阶段 | 本次新增的模型可见信息 | 仍没有自动进入上下文的内容 | 文件 |
| --- | --- | --- | --- |
| ① 初始 | 用户任务、Skill 名称 / 简介 / 路径、三个工具定义 | Skill 正文、规则正文、脚本源码、订单数据 | [01](examples/context-snapshots/01-initial.json) |
| ② 加载 Skill | `read_file` 调用和完整 `SKILL.md` 返回 | 引用资料正文、脚本源码、订单数据 | [02](examples/context-snapshots/02-skill-loaded.json) |
| ③ 读取规则 | `read_file` 调用和风险口径 | 脚本源码、订单数据 | [03](examples/context-snapshots/03-policy-loaded.json) |
| ④ 查询订单 | 模型工具调用和宿主选取的订单 JSON | ERP 全库、MCP 实现源码、连接 / 凭据；本例还剥除了 JSON-RPC 包装 | [04](examples/context-snapshots/04-order-returned.json) |
| ⑤ 执行计算 | 脚本调用参数和结果：预计 7 天、高风险 | 脚本源码、其他未读文件 | [05](examples/context-snapshots/05-calculation-returned.json) |

示例结论可以是：

> PO-1042 预计延期 7 个自然日，按演示规则属于高风险。约定交付日为 2026-10-10，预计交付日为 2026-10-17；订单仍在生产，数据更新时间为 2026-10-13 09:00（UTC+8），来源为虚构教学数据。建议核实预计交期并评估排产影响。这里评估的是预计交期差异，未纳入物料关键性和替代方案。

这段结论是根据实际工具与脚本结果编写的教学答案，未调用模型生成或测量其遵循能力。

### 5.1 一份模型请求的外层结构

```text
{
  input: [
    {role: developer, content: 技能目录及使用说明},
    {role: user, content: 当前任务},
    {type: function_call, name: read_file, ...},
    {type: function_call_output, output: SKILL.md 正文, ...},
    {type: function_call, name: read_file, ...},
    {type: function_call_output, output: 风险口径, ...},
    {type: function_call, name: orders_get_order, ...},
    {type: function_call_output, output: 订单数据, ...}
  ],
  tools: [订单查询工具定义, 文件读取工具定义, 脚本执行工具定义]
}
```

这里是结构示意，不是可直接提交的 JSON。五份附件提供完整 JSON 教学快照；其中教学字段和模型配置仍须按真实 API 调整。

### 5.2 标准与真实宿主的差异

以下并非矛盾，而是相同内容在不同宿主中的不同装配方式：

| 问题 | 不能当成普遍规律的说法 | 本次查到的实际情况 |
| --- | --- | --- |
| Skill 正文放哪里 | 一定放 system message | 可由工具读取返回，也可由宿主直接注入；此 Codex 快照的显式 Skill 片段声明为 `user` role |
| Skill 目录放哪里 | 一定用 XML | 此 Codex 快照的目录片段声明为 `developer` role，正文由目录渲染器组织 |
| 何时展示所有工具 | 连接 MCP 后立即把全部完整 schema 发给模型 | 宿主可以先存注册表，过滤、搜索后再暴露；Codex 有 deferred / tool search / code mode 路径 |
| tool output 格式 | 原样放回全部 MCP JSON | 可以筛选、转换、分模态及截断；本例只保留订单 JSON |
| 目录预算 | Skills 固定最多占 2% 上下文 | 2% 是本次 Codex 实现的初始目录默认预算，不是开放 Skills 标准，也不约束正文总占用 |

此 Codex 固定版本的显式技能片段可抽象成：

```text
消息 role: user
<skill>
<name>order-risk-review</name>
<path>/demo/skills/order-risk-review/SKILL.md</path>
这里是读取到的 Skill 文本
</skill>
```

外部技能来源还可以附带资源访问元数据；实际 skill 名和路径由宿主提供。`<skill>` 标签、role 以及目录预算均是宿主实现事实，不是所有产品必须遵守的 Skills 文件格式规则。[源码 C2–C3](evidence.md#c2)、[官方 Codex 技能说明](https://learn.chatgpt.com/docs/build-skills)

### 5.3 目录多时如何避免撑满上下文

Skill 的典型方式是“目录 → 所选正文 → 所需附件”。MCP 工具也可以采用“服务目录 / 工具搜索 → 所选工具定义 → 调用结果”；后者是宿主的工具发现策略，不是 MCP 与 Skill 的本质差异。

Code mode 还可以让模型编写代码调用多个工具，在代码环境中过滤或聚合数据，再只输出相关结果。原始工具返回仍发生了传输 / 执行，只是没有全部进入主模型窗口；必须主动控制输出才可能减少占用。[源码 C5–C6](evidence.md#c5)

Token 占用取决于实际序列化内容及 tokenizer，不由文件扩展名决定。本例只记录字符数，不把字符数称为 token 数，也不宣称固定百分比的节省。缓存可能降低成本或延迟，但不等于相关信息不再属于逻辑上下文。

## 6. 核心差异与取舍

| 维度 | MCP | Skill | 对实践的影响 |
| --- | --- | --- | --- |
| 标准化对象 | 客户端与服务端能力 / 数据交换 | 技能目录与 `SKILL.md` 的任务包格式 | 前者重点是互操作，后者重点是复用方法 |
| 核心元素 | 工具、资源、提示模板、协议消息 | 元数据、指令正文、可选参考 / 脚本 / 模板 | 都可能带文本与代码，不按文件类型划界 |
| 发现方式 | 服务发现、工具 / 资源 / 提示列表；宿主可加搜索 | 扫描 / 注册目录，展示简介，显式或隐式选择 | 能安装不等于本轮可见或已激活 |
| 运行位置 | 本地服务进程或远程服务，底层还可访问其他系统 | 文件 / 资源包；通过宿主运行脚本或调用已有工具 | 本地不等于 Skill，远程也不等于 MCP |
| 谁执行 | 宿主发起调用，服务实现动作 | 模型解释流程，宿主执行步骤中的工具和脚本 | Skill 本身不是独立运行引擎 |
| 进入上下文 | 暴露的工具契约、必要服务说明、选中的资源 / prompt、调用结果 | 目录、选中正文、按需附件、脚本输出 | 两者都可以按需加载 |
| 能否直接访问真实数据 | 服务实现并获授权后可以 | 可以借 MCP，也可借 CLI、SDK、HTTP 或用户给的数据 | Skill 并不依赖 MCP 才能工作 |
| 权限 | 客户端策略 + 服务授权 + 底层系统权限 | 依赖宿主与所调用工具；文字规则不授予权限 | `allowed-tools` 等字段须看宿主支持，不能越权 |
| 状态 | 业务状态由服务 / 业务系统管理；当前协议跨请求显式传递标识 | 文件保存方法，执行状态由宿主 / 工作文件维护 | 二者都不是完整会话记忆系统 |
| 稳定性来源 | schema、参数验证、程序实现、错误契约 | 清晰流程、脚本及反馈；自然语言仍有执行偏差 | 硬约束要放入代码与授权层 |
| 运维与成本 | 版本兼容、服务可用性、认证、日志与发布 | 描述触发、资料更新、脚本依赖、工具名变化 | “只写一个 Markdown”仍可能有维护成本 |

MCP 的收益是让多个宿主复用相同能力契约，减少每个宿主分别对接业务系统的工作；代价是增加协议适配和服务生命周期。已有简单 CLI 就能完成一次任务时，不一定值得先包装 MCP。

Skill 的收益是让不同任务复用组织经验，并把细节延迟加载；代价是发现质量、模型遵循、环境依赖与资料漂移。一份写死特定工具名和路径的 Skill，即使格式合法，也未必能在另一个宿主中直接使用。

## 7. 常见误解，配合反例理解

| 说法 | 更准确的解释 / 反例 |
| --- | --- |
| MCP 就是 function calling | Function calling 连接模型与宿主；MCP 连接宿主客户端与能力服务。前者可以调用 MCP，也可以调用普通本地函数 |
| Skill 就是一个更长的 system prompt | Skill 是可发现、按需加载、可带资料和脚本的任务包；正文不一定以 system role 注入 |
| MCP 只管动作，Skill 只管知识 | MCP Resources / Prompts 可供资料与提示；Skill 脚本也可以完成计算与 API 调用 |
| Skill 能代替所有 MCP | Skill 可以教模型用 CLI 调 API，但仍需工具、认证与稳定接口；没有凭据不能凭文字取得业务数据 |
| 有了 MCP 就不需要 Skill | `get_order` 会查订单，不一定知道企业的风险阈值、证据要求和报告格式；这些可以交给 Skill，也可由任务指令提供 |
| 安装 Skill 后模型永久学会了 | 它改变的是可用上下文与工作资源，不是模型权重；未加载、被压缩或宿主未支持时行为可能不同 |
| 运行脚本等于读完整个脚本 | 程序执行与模型读源码不同；主模型可以只收到简短运行结果 |
| MCP 服务器知道完整聊天 | 通常只收到调用参数、协议元数据及宿主主动发送的信息；不会因“连上 MCP”自动获得整段历史 |
| 调用一个 MCP 工具一定只做一个原子操作 | 工具内部可编排多个 API，甚至调用其他模型；MCP 不限制内部实现，只提供外部契约 |
| Skill 是安全沙箱 | “不要删除数据”是一条流程指令；真正阻止删除需要工具准入、服务端授权或执行隔离 |

额外区分：Plugin 常是安装 / 分发单位，可同时装 MCP 配置与 Skill；`AGENTS.md` 常承载当前项目普遍适用的规则，而 Skill 承载按任务选择的专门流程；RAG 偏向检索资料，Skill 偏向复用完成任务的方法，但都可以互相使用。具体装配仍看宿主。[官方插件 Skills 说明](https://developers.openai.com/plugins/concepts/skills)

## 8. 场景选择矩阵：充分举例

| 场景 | 合适组合 | 决定性原因 | 前提 / 边界 |
| --- | --- | --- | --- |
| 用户贴了一段文章，按公司风格润色 | Skill | 输入数据已在上下文，主要缺少写作规则与模板 | 无需为此额外建设 MCP |
| 只查某订单当前状态 | MCP 工具即可 | 关键是实时、受权的数据入口 | 用户任务已足以规定操作；MCP 不是唯一可用接入方法 |
| 根据 ERP 订单分析交付风险 | MCP + Skill | 一边提供事实，一边规定风险口径和证据输出 | 先确认身份 / 数据范围与业务规则版本 |
| 同样的风险分析，但用户已上传完整 JSON | Skill + 文件 / 进程工具 | Skill 流程复用，数据源改为用户文件 | 不强制再次查询 MCP；说明数据日期 |
| 按固定模板生成每周销售报告 | CRM MCP + 报告 Skill + 计算工具 | 查询口径、统计过程和格式均可复用 | 聚合可在服务 / 脚本完成，减少大明细进入上下文 |
| 从 GitHub 拉 PR，按团队规则审查 | GitHub MCP 或 CLI + 审查 Skill | 集成负责读取，Skill 规定审查维度 | 两种接入可替换，读取权限和仓库范围须一致 |
| 本地 PDF 按既定流程提取表格 | Skill + 已有 PDF / shell 工具 | 重点是文档处理流程和脚本 | 扫描件可能需要 OCR，但不因格式而必需 MCP |
| 让多个 Agent 产品都接同一工厂系统 | MCP 为主 | 标准化查询 / 操作契约，减少逐宿主定制 | 不同宿主支持的协议版本和原语仍要验证 |
| 每日自动执行供应风险检查 | 调度器 + Skill + 数据工具 | 调度器负责何时启动，Skill 负责工作方法 | Skill / MCP 本身不会自动按时唤醒任务 |
| 付款或关键变更必须按审批流程执行 | 确定性服务 / 工作流 + 授权；MCP 可作入口，Skill 可辅导 | 关键步骤必须可强制、可审计 | 不能把审批要求只写在 Skill 自然语言里 |

一个 Skill 可以调用多个 MCP server；一个 MCP server 的工具也可以被多个 Skill 使用。例如“供应商月报”和“单订单风险分析”都能复用订单工具，月报还可能同时用文档、邮件草稿和库存工具。

如果需求从“复用业务能力”变成“统一执行方法”，重点转向 Skill；如果从“处理现成材料”变成“查询实时企业数据”，就需要数据接口，可用 MCP、CLI 或原生工具。若要求精确保证顺序，则增加代码编排，而不把保证寄托在更多提示词上。

## 9. 版本差异：旧教程为何有 initialize

| 规范时代 | 典型启动 / 请求方式 | 理解要点 |
| --- | --- | --- |
| `2025-11-25` 及以前 | `initialize` → 返回能力 / 版本 → `notifications/initialized` → 正常请求 | 握手建立协议状态 |
| 本次 `2026-07-28` | 每个请求带 `_meta` 中的版本与能力；可先 `server/discover` | 无初始化握手；当前协议核无隐式会话状态 |

因此，看到 `initialize` 例子不表示它完全错误，而要检查其版本。新旧客户端要互通，需要相应兼容实现；不能把新字段拼到旧 SDK 上就认为已经升级。[官方版本与兼容规则](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)

“协议无状态”也不表示订单、购物车或数据库不能有状态。服务可返回业务句柄，后续请求显式携带该句柄；状态属于业务系统或明确的任务资源。协议连接与一段 Agent 聊天不是同一个对象。

这一变化不影响本文核心区别：宿主仍把 MCP 提供的能力 / 数据映射到模型交互，Skill 仍向宿主中的 Agent 提供任务方法。

## 10. 源码真实执行路径

本次没有仅停在官方介绍，沿固定 Codex 源码核对了两条路径：

**MCP 路径**：MCP 工具元数据 → `parse_mcp_tool` 提取说明与 schema → `mcp_tool_to_responses_api_tool` 转成模型工具 → `Prompt.tools` 暴露 → 模型调用进入 `McpHandler` → `handle_mcp_tool_call` 及准入 / 调用 → 结果处理与模型适配 → 后续模型输入。[C1、C4–C6](evidence.md)

**Skill 路径**：技能目录渲染 → model-visible 目录片段 → 用户显式 mention 收集 → 读取主文件 → `SkillInstructions` 包装正文 → 上下文片段进入模型。模型隐式选用还可通过现有文件工具读正文，与本报告教学路径一致。[C2–C3](evidence.md#c2)

一个有辨识度的实现事实：`AvailableSkillsInstructions.role()` 返回 `developer`，而 `SkillInstructions.role()` 返回 `user`。这直接反驳“Skill 一定是拼进 system prompt”的绝对说法；只说明所核对版本的此条实现路径。

另一个事实：MCP schema 经过宿主转换，并可以延迟加载。MCP 标准不规定模型工具的全部格式，宿主适配不是可以忽略的一层。

## 11. 验证结果与未决问题

| 核验项 | 结果 | 可证明 / 不可证明 |
| --- | --- | --- |
| 官方规范与产品文档 | 已按 2026-10-13 实际打开读取 | 规范机制与产品声明；不代表所有安装版本都实现 |
| 10 个 Codex 文件 | 本地内容与官方固定 commit 原文 SHA-256 全部一致 | 固定源码的真实实现；不证明当前桌面二进制与开关 |
| 8 个 MCP 请求场景 | 发现、列表、正常订单、不存在订单、非法参数、未知工具、缺少元数据、版本不匹配均通过预期断言 | 教学服务与本例客户端的 stdio 交换；不是全面协议合规认证 |
| 8 个计算场景 | 7 天、0 天、1 天、6 天、提前交付预测、缺失日期、已交付状态、无效日期通过 | 示例业务口径；不是普适供应风险模型 |
| 5 份上下文快照 | 根据真实文件读取 / 工具返回构造 | 展示装配原理；工具选择预设，无模型自动选择成功率 |
| 图表与报告 | 结构 / 链接及视觉检查详见 [图表验收](assets/diagram-validation.json) | 文档可读性；不扩张为生产验证 |

所有精简验证数据见 [validation.json](validation.json)，源码指纹见 [source-manifest.json](source-manifest.json)。实际运行不会访问企业系统、读取凭据或产生付费模型请求。

仍需按具体落地环境确认：宿主支持哪个 MCP 版本、是否展示 Resources / Prompts、是否有工具延迟发现、怎样读取 Skill、哪些脚本可以运行、如何做鉴权与确认、压缩后怎样恢复技能规则。公开协议和源码无法替代这些环境验证。

相关报告：[Codex 上下文专题](../../research/openai--codex/context-and-automations.md) · [模型 API 与工具调用协议](../llm-api-protocols/README.md) · [比较总索引](../INDEX.md)。
