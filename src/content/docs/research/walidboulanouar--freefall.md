---
title: "Freefall 深入研究：流式多端桌面语音 Agent 的快慢分层架构与纵深安全实践"
description: "基于 walidboulanouar/freefall v0.2.0 源码核对，拆解其 Python 大脑 + Swift/Rust 原生端分离架构、流式逐行派发、快慢决策模型分层、无障碍后台操控与工程级安全防线。"
tags: ["Agent 运行时", "个人助手", "桌面操控"]
date: "2026-12-16"
---

# Freefall 深入研究：流式多端桌面语音 Agent 的快慢分层架构与纵深安全实践

## 结论摘要

Freefall（`walidboulanouar/freefall`，MIT 协议）是面向 macOS（并附带 Windows / Linux 预览端）的开源语音与持续屏幕桌面 Agent，定位为闭源产品 OpenAI Skydive 的模型无关开源替代品。它跳出了传统 GUI Agent“截一张图 → 等大模型吐完 JSON → 抢占真实鼠标点击”的慢节奏，改用**持续变化门控视频流 + 逐行流式命令派发 + 独立快速决策模型（System One）并行做风控/验收 + macOS 无障碍后台直控（不移动用户鼠标）**的组合拳，把桌面操控做到了接近实时的响应手感。

它最突出的工程价值并不只是“能用任意模型点屏幕”，而是在**执行安全与跨端契约**上做到了极高的完成度：包括三语言（Python / Swift / Rust）共享 JSON Schema 协议校验、Private 模式按 PID + 进程启动时间防复用的 Fail-Closed 隐私截屏、覆盖 11 种语言与 Unicode 同形字反混淆的安全底线、以及测试代码量超过业务代码（仅 Python 单测就达 2.4 万行）的全离线测试体系。但需清醒看到：当前 v0.2.0 仍处早期爆发期，官方多模型跑分表（`tested_models.json`）尚未填入实测数据，Live 实时模式与 Windows / Linux 端均处于 Preview 阶段且存在明确功能缺口。

---

## 1. 定位与价值

### 1.1 项目资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 模型无关的开源语音 + 持续屏幕桌面操控 Agent（“Talk, it clicks”） |
| 代码仓库 | [walidboulanouar/freefall](https://github.com/walidboulanouar/freefall)（7,198 Stars / 1,255 Forks / 575 Open Issues，建仓于 2026-12-15） |
| 核对源码快照 | Tag `v0.2.0` 后 2 commits：`736c8378bb37fabd003f4554ce3ec6a4c71f6af8`（2026-12-16） |
| 许可证 | **MIT**（根目录 `LICENSE` 已核对；可选指针服务 Dexter-1 独立部署，Apache 2.0） |
| 代码规模（源码实测） | Python 大脑 `22,661` 行 + Python 单测 `24,315` 行（131 文件）；Swift macOS 端 `20,097` 行 + 单测 `7,661` 行（56 文件）；Rust Win/Linux 端 `14,215` 行（含 `core`/`windows`/`linux`）；共享协议 Schema `531` 行 |
| 研究日期与核验口径 | 2026-12-16；规划循环、命令语法、瞬时指令、Saved Routines、安全门禁、决策模型、协议 Schema、Swift 执行器与 Rust 客户端均为**源码直接核对**；GitHub 指标经 `gh api` 实时拉取；延迟数字与产品对比表引用仓库文档（官方声明），本次未在真机联网调用商业模型跑分 |

### 1.2 日常语言理解：它和传统“截屏点鼠标”Agent 有什么区别？

可以把传统桌面 Agent 想象成一位**坐你旁边、但反应慢半拍的实习生**：每次你下达指令，他先拿手机拍一张屏幕照片，低头写完一整张操作清单，再伸手抢过你的鼠标一步步点——期间你没法用电脑，他写清单的时候屏幕变了也不知道，而且每点一下都要等大模型慢慢想清楚“安不安全、干完没有”。

Freefall 把这位助手拆成了**“快反应小脑 + 慢思考大脑 + 隐形机械手”**：

1. **顺手的事不动大脑**：你说“往下滚一点”“下一个标签页”“打开 Safari”，本地规则引擎 1 毫秒内直接执行，零模型调用、零 API 费用。
2. **一边说话一边看屏、一边吐字一边干活**：画面只在有变化时持续推送；大模型每写完一行命令（如 `click`），不用等整段回复结束，立刻丢给执行器去点，同时后台并行把这行命令发给轻量“判官模型”做风险打分。
3. **后台隐身干活，不抢你的鼠标**：在默认 Background 模式下，macOS 端优先通过系统无障碍接口（Accessibility API）直接按按钮、填输入框，你的真实鼠标指针纹丝不动，你可以在另一个窗口继续聊天或写文档。
4. **随时急刹、危险才问**：只有“发送消息/邮件、删除、付款、填密码”这类不可逆动作会弹窗倒计时求确认；任何时候连按两下 `Esc` 立刻全停并释放所有按住的键。

### 1.3 市场定位与竞品对照（官方声明 + 源码核对）

| 维度 | Freefall | OpenAI Skydive | HeyClicky | 传统截图轮询型开源 Agent（如早期 OS-Copilot 类） |
| --- | --- | --- | --- | --- |
| 开源协议 | MIT 全开源 | 闭源 | 闭源（仅留旧版 MIT 快照） | 多数 MIT / Apache-2.0 |
| 模型绑定 | 任意模型（OpenAI / Anthropic / Gemini / OpenRouter / DeepSeek / 本地 Ollama·vLLM / 免 Key ChatGPT 订阅通道） | 仅 OpenAI | 厂商选定 | 通常支持多 VLM，但少有独立决策模型层 |
| 平台支持 | macOS 14+ 完整原生；Win / Linux Rust 预览版 | macOS | macOS / Windows | 多为 Python 跨平台脚本 |
| 鼠标占用 | 默认 Background 后台无障碍直控，不抢鼠标 | 桌面级交互 | 桌面级交互 | 普遍依赖全局鼠标/键盘注入 |
| 定价模式 | 免费开源，按自配模型用量付费 | ChatGPT Pro 起步（\$100/月） | 免费档 / \$20 / \$100 档 | 自付 API 费用 |

---

## 2. 功能与边界

### 2.1 核心产品能力（源码核对）

1. **四档执行模式（由大脑与客户端双重硬约束）**：
   - `dry-run`（CLI 与协议默认值）：完整规划 OS 事件并驱动桌面伙伴光标飞到目标位置，但绝不向系统注入任何输入（Swift 端直接实例化 `RecordingPoster` 隔离 OS 接口，核对 `app/Sources/FreefallClient/Executor.swift` L153）。
   - `background`（macOS App 默认值）：优先走无障碍元素直控（`ax-press` / `ax-focus` / `ax-insert` / `ax-select-all`），不支持时退化为 `CGEventPostToPid` 定向发给目标进程，用户鼠标不移动；系统级快捷键（如 Spotlight `Cmd+Space`、`Cmd+Tab`）在大脑侧直接拦截并反馈原因（核对 `brain/loop.py` L126–155, L392–436）。
   - `drive`（需在设置中显式开启授权）：调用真实 HID 事件流操作鼠标键盘，用户一动鼠标或敲键盘立刻交出控制权并释放按住的键；开启 Private 模式时还会逐层检查窗口堆叠，拒绝点到被其他应用遮挡的坐标（`off_target_window`，且绝不把遮挡应用名泄露给大模型）。
   - `guide`（只讲只画绝不动手）：仅放行 `say`/`point`/`circle`/`arrow`/`highlight`/`box`/`step`/`label`/`card`/`answer` 等展示类动词，大脑与客户端分别在代码层硬拒绝一切点击、输入和 `open` 指令。
2. **零模型“瞬时指令”与“安全可复用例程（Saved Routines）”**：
   - 瞬时指令（`src/freefall/instant.py`）：在模型调用前匹配常见英语与西班牙语短语（滚屏、翻页、切换标签、缩放、查找、前进/后退、刷新、撤销、点击指针处、打开应用/文件夹/链接、15 秒内说“again / a little more”重复滚动），零延迟且照常走安全门禁。
   - Saved Routines（`src/freefall/tasks/routines.py`）：v0.2.0 新增；仅在 Private 模式成功完成用户任务后生成候选步骤供人工审查保存，**严禁序列化裸坐标、元素编号 `#N`、字段值或原始打字内容**，只保存 `(action, role, label)` 及搜索词在用户请求中的词位索引；回放时要求当前界面存在唯一且启用的非弹窗元素，否则无缝退回大模型规划。
3. **无 SDK 极简多模型接入 + 免 Key ChatGPT 通道**：
   - 核对 `src/freefall/providers/__init__.py` 与 `pyproject.toml`：不引入 OpenAI/Anthropic/Google 官方 SDK，全部用 `httpx` + `websockets` 手写薄适配层，覆盖 `openai`、`anthropic`、`gemini`、`gemini-computer-use`、`openrouter`、`deepseek`、`vercel`、`ollama`/`lmstudio`/`vllm`/`openai-compatible`。
   - `chatgpt:` 适配器（`providers/chatgpt.py`）：复用用户本机已登录的 Codex CLI（`app-server` JSON-RPC 模式），**不读取也不接触用户凭据**，仅开放一个 `freefall_commands` 工具并封锁 22 项内置能力，让有 ChatGPT 订阅但无 API Key 的用户也能跑。
4. **本地离线语音（STT）与可选常驻 Live 实时模式**：
   - 推送说话（Push-to-Talk）支持云端 STT（OpenAI / DeepSeek / Gemini / Groq）与两类完全不出本机的方案：内置 ONNX Runtime CPU 模型（`parakeet:v3`、`canary:180m-flash`、`whisper:small/turbo`，锁定 HF commit 并做 SHA-256 校验，核对 `audio/local_speech.py`）和本地 `whisper.cpp` 服务（`whisper-local`，强制仅允许回环地址、禁重定向、禁代理）。
   - Live 模式（`src/freefall/live/agent.py`）：常驻一条实时多模态连接（Gemini Live / OpenAI Realtime），约 1 fps 推屏与持续收音，通过 `act`/`find`/`check`/`say`/`draw`/`task` 六个工具边听边干活，并可把长任务委托给常规 Planner 后台跑。
5. **双向生态集成：MCP Server + Dexter 指针通道**：
   - `freefall mcp`（`src/freefall/mcp/__init__.py`）通过 Unix Domain Socket（Windows 为回环端口 + 随机令牌文件）复用运行中的大脑，对外暴露 `observe` / `run_task` / `act` / `decide` / `point` / `stop` / `set_mode` 等 9 个工具给 Claude Code、Codex、Cursor 调用；未连接 App 时强制降级为 `dry-run`。
   - 可选 `FREEFALL_POINTER=dexter`（`src/freefall/point/dexter.py`）：将精细鼠标定位委托给独立部署的 0.8B 专用视觉指针模型 Dexter-1，仅在 Private 模式下工作，并在发出的截屏上绘制虚拟光标。

### 2.2 能力边界与核心限制（源码与文档实证）

| 维度 | 优势区 | 明确短板与核对事实 |
| --- | --- | --- |
| 平台成熟度 | macOS 14+ 原生 Swift 菜单栏 App 功能完备（含伴侣浮层、屏幕画笔、Keychain、自动更新） | Windows（未签名 MSI）与 Linux（AppImage）均为 v0.2.0 预览版；核对 `protocol/freefall-protocol.v1.json` L61–64，**两端均未实现 `draw` 能力**（无画布与伴侣浮层）；核对 `clients/windows/src/background.rs` L106–108，**Windows 后台模式拒绝所有带修饰键的快捷键**（如 `Ctrl+S`），因为 `PostMessage` 无法改变线程修饰键状态，必须切回 Drive 模式 |
| 基准与模型实测 | 内置 6 时钟日志与 `freefall bench` 工具框架 | 源码核对 `src/freefall/tested_models.json` **目前为空列表**（`openrouter: []`, `vercel: []`），官方公开的多模型成功率与延迟横向榜单尚未产出 |
| Live 实时模式 | 架构完整，支持 `@"target"` 语义寻址（先查 AX 树再回退 grounding 模型）与防裸坐标漂移（16px 容差） | README 明确标注为 Preview；**OpenAI Realtime 后端尚未针对真实线上 API 实测**；`qwen:`（Qwen Omni）未经测试且在 App 中隐藏；开启本地语音时 Live 模式强制禁用 |
| 安装与签名门槛 | 提供一键 SHA-256 校验安装脚本与 `make app-stable` 自签名工具 | `Freefall.dmg` 尚未通过 Apple Developer ID 签名与公证，首次手动打开需在系统设置放行 Gatekeeper；源码频繁重编需用 `make app-stable` 避免 macOS 权限失效 |
| 本地语音与平台限制 | 离线 ONNX 语音不依赖云端与 API Key，且支持复用 Handy 已下载权重 | `local-stt` 仅支持 **Python 3.12 / 3.13**（因锁定 `onnxruntime==1.23.2` 以兼容 Intel Mac，核对 `pyproject.toml` L80–85）；`chatgpt:` 适配器依赖 POSIX `os.getuid()` 校验可执行文件属主，**Windows 不可用**（核对 `providers/chatgpt.py` L152–159） |
| 隐私与网络暴露 | Private 模式屏蔽他窗、零遥测、密码框值永不读取 | 默认“全屏模式”仍会将整个屏幕帧发往所选云端规划/决策模型；本地 `runs/*.jsonl` 包含提示词、输入文本和模型输出，需用户自行保管 |

---

## 3. 架构与实现（源码核对）

### 3.1 系统全景架构

Freefall 采用典型的**“单大脑 + 多端薄执行器 + 强契约协议”**分层架构。Python 负责一切认知、编排、安全研判与模型适配；各操作系统原生客户端（macOS 用 Swift，Windows / Linux 用 Rust）负责采集屏幕、读取无障碍树、隐私裁剪与系统输入注入，二者通过本地 WebSocket（`ws://127.0.0.1:8765/v1/session`）通信：

```mermaid
flowchart TB
    subgraph Client["原生客户端层 (macOS Swift / Win·Linux Rust)"]
        Cap["屏幕采集 + 变化门控<br/>ScreenCaptureKit / WGC / X11·Portal"]
        AX["目标应用无障碍树读取<br/>AXUIElement / UIA / AT-SPI"]
        Mic["麦克风 / Push-to-Talk<br/>PCM16 24kHz"]
        Exec["四模式执行器<br/>Dry-run / Background(AX+PID) / Drive / Guide"]
        Guard["隐私与急刹守卫<br/>PID+启动时间校验 / Escx2 / 用户接管检测"]
        Overlay["伴侣浮层与屏幕画布<br/>(仅 macOS 完整实现)"]
    end

    subgraph Wire["强契约通信层 (protocol/freefall-protocol.v1.json)"]
        WS["本地 WebSocket<br/>34 种 JSON 信封 + 13B 二进制媒体帧"]
    end

    subgraph Brain["Python 大脑层 (src/freefall/)"]
        Instant["零模型快道<br/>instant.py / Saved Routines"]
        STT["语音转写层<br/>ONNX 本地 / whisper-local / 云端"]
        Planner["流式规划循环 (brain/loop.py)<br/>LineParser 逐行解析 + early_done 预热"]
        Live["Live 实时会话 (live/agent.py)<br/>Gemini Live / OpenAI Realtime"]
        Decider["快速决策层 (decide/)<br/>OpenAI Decisions / Jev / Nemotron / Local"]
        Safety["纵深安全门禁 (safety/gate.py)<br/>反混淆硬拒 + 必确认 + Fast Path + 名称底线"]
        MCP["MCP Server (freefall mcp)<br/>供 Claude Code / Codex / Cursor 接入"]
        Clocks["6 时钟本地 JSONL 遥测 (clock.py)"]
    end

    Cap & AX & Mic -->|二进制帧 + ax.elements| WS
    WS --> Instant & STT & Planner & Live
    Instant --> Safety
    STT --> Instant
    STT --> Planner
    Planner -->|逐行流式入队| Safety
    Planner <-->|step_done / needs_replan / target| Decider
    Live <-->|find / check / act| Safety
    Safety <-->|并行 risk 打分| Decider
    Safety -->|computer.commands / confirm.request| WS
    WS --> Exec & Overlay
    Guard -.->|nack escape / 停止采集| WS
    MCP <-->|Unix Socket / Loopback Token| Brain
    Planner & Safety --> Clocks
```

### 3.2 核心机制一：低延迟流式规划与并发重叠（`brain/loop.py`）

传统 GUI Agent 的延迟瓶颈在于“串行等待”：等完整响应 → 等安全检查 → 等执行 → 等界面稳定 → 再发起下轮规划。核对 `src/freefall/brain/loop.py`，Freefall 用四项流水线重叠技术压榨端到端延迟：

1. **逐行流式派发 + 并行风控预评估（L1111–1195）**：
   - 规划模型被要求每行输出一条 DSL 命令（`LineParser` 对 Markdown 列表符、反引号、函数括号 `click(10, 20)` 与智能引号做了宽松容错）。
   - 每当流式 chunk 中出现换行符，`handle()` 立刻把解析出的命令创建一个异步风控任务 `asyncio.create_task(self.gate.assess(...))`，连同命令一起推入有序队列 `asyncio.Queue`。
   - 独立协程 `dispatcher()` 严格按序消费队列，调用 `gate.finalize` → `executor.execute`。结果是：**第一条点击在模型刚吐完第一行就已执行，后续行的风控评估在排队期间已提前完成**。
2. **推测式下一轮预热（`early_done` Overlap，L1505–1540）**：
   - 上一轮如果执行了修改动作但模型没写 `done`，大脑进入下一轮时会**同时**启动两件事：用快速决策模型判断任务是否已经完成（`_early_done()`），以及直接启动下一轮大规划模型流式请求（`_turn(turn)`），并用一个 `asyncio.Event`（`self._hold`）卡住新轮次的命令派发。
   - 若 `early_done` 返回概率 `>= 0.8`，立刻取消正在生成的规划轮次，直接宣告任务完成；否则放行 `self._hold`，规划模型的首字延迟已经被隐藏掉了。
3. **流式生成中的过期计划检测（`_replan_watch`，L1279–1322）**：
   - 实操模式下，规划流进行期间每 100ms 轮询帧环。若在非自身动作后 1 秒外出现大于画面面积 2% 的变化（或窗口数量/尺寸变化，避免漏掉小弹窗同时过滤光标闪烁），立刻问决策模型 `needs_replan`；概率 `>= 0.6` 时直接中止当前流并基于新画面重规划。
4. **防死循环与按客户端时钟判稳（`_settle` / `_after_repeat`，L1242–1381）**：
   - 连续两轮执行完全相同动作且画面零变化时先发反馈警告，第三次直接拦截并以 `stuck` 结束，避免死烧 token。
   - 判断操作是否生效时，结合客户端自身时钟的帧采集时间（`captured >= posted_client_t`）与变化计数器（`ring.changes`），避免了跨机/粗粒度时钟及帧与 ACK 乱序到达引发的误判；若点击或回车后界面毫无反应，即使模型接着写了 `done` 也会被拒收。
5. **全链路 6 时钟观测（`clock.py`）**：
   - 每条命令独立记录 `observation`（帧龄）、`transport`（请求到响应头）、`inference`（响应头到行首 token）、`line`（行生成耗时）、`dispatch`（风控 + 注入耗时）、`app_response`（注入到首帧画面变化）、`feedback`（变化帧到下轮请求），写入本地 `runs/*.jsonl` 并可通过 `freefall replay` 打印明细表。

### 3.3 核心机制二：快慢分层决策体系（`decide/` 与 `safety/gate.py`）

Freefall 把所有“有界判别题”从大模型主循环里剥离出来，统一抽象为 `Decider` 协议（`src/freefall/decide/base.py`），只支持三种强类型题型（`predicate` 布尔概率、`choice` 单选、`score` 分级打分）和五个标准问题：

- `addressed_to_agent`：语音片段是不是在跟助手说话？
- `target`：用户说“点这个/那个”时，光标下的哪个无障碍元素最可能是所指目标？
- `step_done`：看最新截图 + 无障碍状态，预期效果是否已达成？
- `risk`：这步操作是否属于不可逆高风险（发消息/删数据/付款/输凭据）？
- `needs_replan`：屏幕意外变化是否让当前计划失效？

**可插拔决策后端**覆盖从云端专用小模型到全本地推理：
- `openai:gpt-6-luna`（OpenAI `/v1/decisions` 专用决策 API，复用连接池）
- `jev` / `jev:openrouter:typesafe/jev-1.14`（TypeSafe System One 接口）
- `nemotron`（自托管 NVIDIA Nemotron 3.5 Decision 8B，走 `/systemone`，**纯文本不传图**；源码 `decide/nemotron.py` 特意声明 `text_only = True`，使安全门禁强制保留本地规则底线，且任何畸形/空回复抛出 `MalformedDecision` 走 Fail-Closed 弹窗确认）
- `structured:<provider>`（任意大模型用结构化 JSON 模拟决策器）
- `local`（纯离线启发式规则，零网络零延迟）

**安全门禁的四级裁决流水线（`safety/gate.py`）**值得单独拿出来学习：

```mermaid
flowchart LR
    Cmd["解析后的单条命令"] --> R1["1. 硬拒绝规则<br/>反混淆 Shell 危险命令<br/>curl|sh / rm -rf / sudo / Win 破坏指令"]
    R1 -->|命中| Deny["DENY 立即拒绝"]
    R1 -->|通过| R2["2. 必确认规则<br/>删除快捷键 / 发送快捷键<br/>含换行符的输入文本"]
    R2 -->|命中| Ask["CONFIRM 弹窗确认"]
    R2 -->|通过| FP{"3. Fast Path 快道?<br/>仅限 AXTextField/AXSearchField<br/>的 press/type #N + 无敏感词 + 非弹窗"}
    FP -->|命中且 ax_only 成功| Allow["ALLOW 零模型放行"]
    FP -->|AX 聚焦失败或未命中| R3["4. 决策模型并行 risk 打分<br/>+ 目标元素名称/弹窗底线检查"]
    R3 -->|"风险超阈值 / 名称命中11语高危词<br/>/ MalformedDecision"| Ask
    R3 -->|低风险且过底线| Allow
```

源码中几个非常硬核的防绕过细节：
- **Shell 混淆还原（`normalize_for_deny`，L148–158）**：在正则检测危险命令前，先剥离 `${IFS}`、续行反斜杠 `\\\n`、引号切词（`ba''sh` / `$'curl'`）和字母前反斜杠（`s\udo`），并精细识别管道与进程替换（`curl x | env -i sh`、`sh -c "$(curl x)"`、`zsh =(curl x)`），同时不误杀 `curl x | shasum` 或跨行 Markdown 表格。
- **11 语种 + Unicode 同形字反欺骗（`decide/local.py` L57–206）**：把元素名称做 4 路读取——NFKC 兼容归一化（还原全角 `Ｓｅｎｄ`、数学粗体 `𝐒𝐞𝐧𝐝`）、剥离零宽不可见字符、去组合音标（防土耳其语 `SUBMİT` 绕过）、以及西里尔/希腊同形字转拉丁（防 `Ѕеnd` 冒充 `Send`），覆盖英/西/法/德/葡/俄/阿/印/中/日/韩 11 种语言的高危动词与取消词。
- **Fast Path 的 Fail-Safe 降级（`brain/loop.py` L806–826）**：走快道的指令会附加 `ax_only: True` 传给客户端；一旦目标输入框拒绝无障碍聚焦，客户端**绝不退回点击中心像素**，而是返回 `ax_focus_failed`，逼迫大脑退回完整的决策模型风控路径重审。
- **安全松手机制（`_release_where_pressed`，L650–675）**：执行 `hold mouse` 必须先有明确坐标；若拖拽中途 `release mouse` 被用户拒绝或任务中断，大脑会先控制指针移回当初按下的位置（`_held_at`）再松开鼠标，防止把文件误拖进危险区域。

### 3.4 核心机制三：三语言协议契约与原生客户端实现

1. **JSON Schema 单一真相源（`protocol/freefall-protocol.v1.json`）**：
   - 定义 34 种 JSON 信封事件，所有载荷开启 `additionalProperties: false`；音视频与画面走 13 字节大端二进制头（`>BdI`：`kind:uint8` + `ts:float64` + `seq:uint32`），区分截屏 JPEG（1）、麦克风 PCM16 24kHz（2）和语音播报输出（3）。
   - `make test-protocol` 用同一份 Schema 文件同时校验 Python 大脑、Swift `Protocol.swift` 与 Rust `clients/core/src/protocol.rs`，彻底杜绝跨语言字段漂移。
2. **macOS Background 无障碍操控细节（`app/Sources/FreefallClient/Executor.swift`）**：
   - 左键单击先沿命中节点向上最多找 4 层，文本控件走 `kAXFocusedAttribute`，按钮走 `kAXPressAction`；输入文本先走 AX 写入并在 200ms 内轮询 `AXValue` 确认生效（兼容 Chromium/Electron `contenteditable` 的异步树更新，防重复输入）；甚至对 `Cmd+A` 后接输入做了专门的 `SelectedAll` 全选范围校验与哈希防篡改替换，确认真全选了才替换。
   - 若应用不支持 AX，则降级为 `CGEventPostToPid` 直接投递给目标 PID，全程不挪动物理光标。
3. **Private 模式的进程身份锁死（`clients/core/src/privacy.rs` 与 macOS `ProcessIdentity`）**：
   - 仅绑 PID 存在进程退出后 PID 被复用的竞态风险，因此 Swift 与 Rust 客户端均绑定 `(pid, process_start_time)`（Windows 用 `GetProcessTimes` 的 FILETIME，Linux 用 `/proc` 启动 tick）。
   - `FrameGuard` 逐帧校验：一旦出现非目标进程帧、目标进程退出或 PID 被复用，守卫立即永久锁死（latch）并停止本次会话采集；无目标可见窗口时直接拒绝出帧，永不回退全屏。
4. **Rust 跨平台客户端架构（`clients/`）**：
   - 共享 `clients/core` 实现协议、会话、隐私守卫、安全计划与全套 `Fake` 后端，使 Windows/Linux 业务逻辑可在任意 OS 上无真机跑通单测；
   - `clients/windows` 封装 `Windows.Graphics.Capture` + UI Automation（`InvokePattern`/`ValuePattern`/`SetFocus`）+ Win32 `PostMessage`/`SendInput`；
   - `clients/linux` 封装 X11 Composite / Wayland `ScreenCast` + `RemoteDesktop` Portal + PipeWire + AT-SPI D-Bus，并在 CI 中用 Xvfb + GTK 测试夹具跑端到端验证。

### 3.5 核心机制四：工程级纵深安全与供应链纪律

翻遍整个仓库，最令人印象深刻的是作者把桌面 Agent 视作“拥有键盘鼠标权限的高危软件”来对待：

- **工作目录配置防投毒（`src/freefall/config.py` L74–112）**：克隆一个陌生仓库时，目录里的 `./freefall.toml` 可能夹带私货。`CWD_CONFIG_UNTRUSTED` 硬性禁止当前目录配置覆盖 `provider`、`base_urls`、`keys`、`decider`、`confirmations`、`risk_*`、`codex_bin`、`runs_dir`、`reasoning_effort` 等 26 项关键字段。
- **提示词注入围栏与来源溯源（`server/session.py` L57–106）**：用户记忆与历史任务摘要在注入 Prompt 前先剥离围栏符并标注为 `untrusted data`；历史列表还显式区分“用户亲自提问”与“模型/MCP/回放发起的任务”，降低二次提示注入风险。
- **Codex CLI 沙箱封锁（`providers/chatgpt.py` L89–191）**：校验可执行文件及其父目录和软链目标的属主与写权限；裁剪环境变量不传 API Key；禁用 22 项 Codex 功能并二次核验零 MCP 挂载；出现任何非白名单事件直接 Fail-Closed 中断。
- **离线 Ed25519 签名更新（`src/freefall/update.py`）**：发布清单 `freefall-update.json` 由不存放在 GitHub 的离线私钥签名，构建内置公钥验签；叠加严格版本防降级、2GB 流式字节硬顶、SHA-256 校验与 GitHub 域名白名单。
- **依赖锁定与安全门禁（`pyproject.toml` / `CONTRIBUTING.md`）**：Python 全量 `==` 精确锁版本、Rust 全量 `=x.y.z` + `--locked` + `cargo-deny`、GitHub Actions 全部按完整 Commit SHA 锁定、CI 集成 `gitleaks` / `pip-audit` / `actionlint` / `zizmor` / CodeQL / OpenSSF Scorecard。

---

## 4. 选型与落地

### 4.1 适用与不适用场景

| 场景 | 是否推荐 | 原因与建议 |
| --- | --- | --- |
| **macOS 个人高频语音/桌面效率助手** | 强烈推荐尝试 | Background 后台模式 + 瞬时零模型指令 + Guide 教学模式体验极佳；搭配 OpenRouter/Gemini 或本地 Ollama 即可低成本运转 |
| **作为 Claude Code / Codex / Cursor 的本地 GUI 执行手** | 推荐 | 通过 `freefall mcp` 直接获得带安全门禁、无障碍元素表和急刹机制的跨应用桌面能力，比让编码 Agent 裸写 AppleScript/pyautogui 安全得多 |
| **企业/生产环境 Windows 或 Linux 无人值守 RPA** | 暂不推荐 | Win/Linux 客户端仍处 v0.2.0 预览期，缺乏充分真机验证，且 Windows 后台模式不支持组合快捷键；更适合等稳定版或配合确定性 API/Playwright 方案 |
| **零数据出境的严格内网桌面自动化** | 有条件适用 | 必须同时配置本地 VLM（Ollama/vLLM）+ 本地语音（ONNX / `whisper-local`）+ 本地决策模型（`nemotron` 或 `local`），且需接受本地小 VLM 规划精度弱于旗舰云端模型的现实 |
| **跨应用长链路复杂表单/金融交易自动执行** | 谨慎评估 | 涉及高风险与多步状态校验，虽然安全门禁完善，但目前缺少公开基准数据验证长链路端到端成功率 |

### 4.2 最值得借鉴的 5 条 Agent 工程设计模式

即使不直接使用 Freefall，它在代码里落地的以下五点设计模式，对任何 AI 产品或 Agent 运行时开发都有极高参考价值：

1. **确定性前置 + 快慢模型分层**：把能用规则秒解的（Instant Grammar / Saved Routines / 安全硬底线）交给代码；把有界判别题（是否结束、是否高危、是否需重规划）交给低延迟 Decision Model；只让昂贵的大模型负责开放式规划。
2. **流式产出与执行/风控流水线重叠**：不要等大模型吐完一整段 JSON 才行动，设计成“逐行自包含 DSL + 异步并发风控 + 推测式 `early_done` 预热”，体感速度可提升一个数量级。
3. **语义引用优先于裸像素坐标**：优先通过系统无障碍树建立带编号的 `#N` 元素表，执行前由客户端二次验活元素状态；即使保存自动化例程（Routines），也只存 `(role, label)` 而绝不存易碎坐标。
4. **跨语言协议先于代码 + 全离线 Fake 测试**：一份 JSON Schema 同步约束 Python/Swift/Rust，并把所有 OS 副作用抽象为可替换 Seam，让 180+ 测试文件在无网络、无真屏、无真实键鼠注入下全自动运行。
5. **默认假设一切外部输入皆不可信**：把当前目录配置文件、历史任务摘要、应用界面里的元素名称、甚至被篡改的 GitHub Release 账户全部纳入威胁模型，做到每层 Fail-Closed。

### 4.3 与本知识库已有研究的交叉定位

在「Agent 运行时」方向上，Freefall 补齐了本知识库此前偏重**终端/编码运行时（Codex、Pi、Exo、imh-kernel）**之外的**原生 GUI 与语音交互运行时**拼图。它的核心规律与本库已总结的运行时铁律高度一致：**真正决定生产可用性的从来不是“多接几个模型 API”，而是执行准入（权限/沙箱/急刹）、状态与时钟可观测性、以及把宿主事实（AX 元素表、窗口堆叠、进程身份）和模型上下文清晰隔离的工程边界。**

### 4.4 快速验证与落地建议（macOS）

1. **零 Key 安全体验**：先在终端跑 `make demo` 或在 App 引导中选择 `Demo` 脚本模型 + `Dry-run` 模式，确认权限配置和伴侣浮层表现，零网络零风险。
2. **源码构建防权限丢失**：如需从源码频繁修改编译，务必使用 `make app-stable` 创建本机自签名身份，避免每次重编后 macOS 静默失效 Screen Recording / Accessibility 权限。
3. **推荐日常配置组合**：
   - 默认保持 **Background + Private 模式**（按需指定目标应用，或对密码管理器配置 `--exclude-app`）；
   - 语音注重隐私优先启用 `parakeet:v3`（英文/欧语）或 `whisper:small` / `whisper-local`（含中文场景），注意源码安装需使用 Python 3.12 或 3.13；
   - 接入外部编码 Agent 时，在 App 运行状态下挂载 `freefall mcp`（stdio），避免暴露未鉴权端口。
