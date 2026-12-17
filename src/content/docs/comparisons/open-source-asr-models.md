---
title: "开源 ASR / STT 模型全景调研：客户端与自部署选型、硬件需求、延迟、流水线与核心指标"
description: "梳理 2026 年主流开源 ASR/STT 模型（Qwen3-ASR、Whisper v3 Turbo、NVIDIA Parakeet/Nemotron/Canary、Moonshine v2、SenseVoice、FunASR、FireRedASR、Voxtral、Kyutai STT、Zipformer），按端侧离线与服务端自部署对比设备需求、TTFP/TTF/RTF 延迟、VAD 与说话人分离流水线及公开 Benchmark。"
tags: ["多模态与语音", "开源 ASR", "选型对比"]
date: "2026-12-17"
---

# 开源 ASR / STT 模型全景调研：客户端与自部署选型、硬件需求、延迟、流水线与核心指标

> 研究日期：2026-12-17｜范围：2024–2026 年主流开源 / 开放权重 ASR（语音识别 / Speech-to-Text）模型、周边组件（VAD / 对齐 / 说话人分离）与公开榜单。本文基于官方模型卡、仓库文档与公开基准整理，未在本机逐一部署同卡实测；真实 WER/CER 与延迟会随音频信噪比、口音、推理引擎（CTranslate2 / ONNX / vLLM / NeMo / whisper.cpp）及量化精度显著变化，上线前需用目标业务录音抽样实测。

## 核心结论

- **客户端 / 端侧离线（无独立显卡）**：中文/中英极速离线与情感/事件感知首选 **SenseVoice-Small**（INT8 ONNX 约 72–241MB，10 秒音频推理可低至 ~70ms）或 **Zipformer**（真流式）；纯 CPU 低延迟真流式听写首选 **Moonshine v2**（34M–245M，MIT，支持按块流式、无需像 Whisper 补齐 30 秒窗口，TTFT 50–150ms）；Mac（Apple Silicon）或跨平台通用多语兜底用 **Whisper large-v3-turbo**（`whisper.cpp` Q5_0 约 570MB）。跨端离线封装统一首选 **Sherpa-ONNX**。
- **服务端自部署（独立 GPU）**：中文 + 多语种（含 22 种中文方言）与流式/离线一体化首选 **Qwen3-ASR (0.6B / 1.7B)**（Apache 2.0，0.6B FP16 约 2GB 显存，平均 TTFT ~92ms，自带 ForcedAligner 时间戳）；中文纯高精度离线转写看 **FireRedASR**（Apache 2.0），需要热词/标点/说话人分离全套工业管线看 **FunASR**；英文及 25 种欧洲语高吞吐批处理首选 **NVIDIA Parakeet TDT 0.6B v3**（CC-BY-4.0，~1–2GB 显存），英文超低延迟实时语音 Agent 看 **NVIDIA Nemotron Speech Streaming**、**Kyutai STT** 或 **Mistral Voxtral Mini 4B Realtime**。
- **落地避坑铁律**：生产级语音转写**从来不是单个 ASR 模型的事**，必须把 **VAD（防静音幻觉）+ 流式/批处理 ASR + 标点/逆文本规范化（ITN）+ 说话人分离（Diarization）** 连成管线；实时语音 Agent 盯 **TTFP（首字临时延迟）与 TTF（说完定稿延迟）**，离线转写盯 **真实噪声音频 CER/WER 与 RTFx 吞吐**。

---

## 一、定位与全景分层：为什么开源 ASR 已走出“只有 Whisper”的时代

过去很长一段时间里，提到开源语音识别大家只想到 OpenAI Whisper。但到了 2026 年，开源 ASR 已经清晰分化为三条专门赛道：

1. **端侧轻量 / 真流式引擎**（Moonshine v2、Zipformer、SenseVoice-Small、Parakeet Realtime）：解决 Whisper 必须按 30 秒窗口切块、CPU 延迟高、端侧容易发烫和产生静音幻觉的痛点，实现毫秒级边说边出字。
2. **高吞吐专用声学模型**（Parakeet TDT v3、Paraformer、Nemotron Speech）：用 FastConformer / TDT / 非自回归架构把单卡吞吐拉到几百倍实时速，1 小时录音几秒转完，省显卡成本。
3. **LLM 融合语音大模型**（Qwen3-ASR、FireRedASR-LLM、Canary-Qwen-2.5B、Voxtral）：用大模型做解码器，大幅提升**强噪音、重口音、中英混排、方言、专业上下文纠错**能力，甚至能在转写同时直接做会议总结。

```mermaid
flowchart TD
    Start["ASR / STT 选型起点：先看场景与硬件"] --> Client["客户端 / 端侧离线<br/>无独显（手机/桌面/浏览器/IoT）"]
    Start --> LocalMac["Apple Silicon 本地<br/>M1-M5（whisper.cpp / MLX）"]
    Start --> Server["服务端自部署<br/>独立 NVIDIA GPU（2GB-24GB+）"]

    Client --> C1["中英极速离线+情绪/事件：SenseVoice-Small"]
    Client --> C2["CPU 极速真流式听写：Moonshine v2 / Zipformer"]
    Client --> C3["99 语种通用兜底：Whisper Turbo (whisper.cpp / WASM)"]
    Client --> C4["移动端/嵌入式统一运行时：Sherpa-ONNX"]

    LocalMac --> M1["流畅跑 Whisper Turbo / Moonshine / Qwen3-ASR 量化版"]

    Server --> S1["中文+方言+多语全能（流式+离线）：Qwen3-ASR (0.6B/1.7B)"]
    Server --> S2["中文工业全家桶（热词/标点/分离）：FunASR / FireRedASR"]
    Server --> S3["欧美语高吞吐批处理：Parakeet TDT 0.6B v3"]
    Server --> S4["欧美实时语音 Agent：Nemotron Streaming / Voxtral / Kyutai STT"]
    Server --> S5["长音频会议纪要管线：Silero VAD + WhisperX / Qwen3 + pyannote"]
```

---

## 二、客户端 / 端侧可运行的开源 ASR 模型

客户端能否流畅跑 ASR，主要看三件事：**模型体积能否塞进安装包/浏览器缓存**、**是否支持纯 CPU / Metal / WebGPU 实时推理**、以及**是否支持流式分块（不用憋完一整句话再卡顿出字）**。

### 2.1 主流客户端 / 端侧模型对比

| 模型 | 参数量 / 常见体积 | 运行形态 | 最低硬件门槛 | 典型延迟 / 速度 | 流式能力 | 语言与中文支持 | 协议 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SenseVoice-Small**（阿里 FunAudioLLM） | ~234M；INT8 ONNX 约 **72–241MB**（视导出配置） | Sherpa-ONNX / ONNX Runtime / Python | 普通手机 CPU、桌面 CPU | 非自回归极快：**10 秒音频约 ~70ms**（比 Whisper-Large 快约 15 倍） | 配合 VAD 做短段准实时 | **中、粤、英、日、韩**极强，附带情绪与笑声/掌声事件标签 | 开源（商用友好，按仓库核对） |
| **Moonshine v2**（Tiny / Small / Medium） | **34M / 123M / 245M** | ONNX Runtime / Sherpa-ONNX / CPU | 树莓派、手机 CPU、笔记本 CPU | 变长窗口无 30s 补零，消费级硬件 TTFT 可低至 **50–150ms** | **原生真流式**（滑窗自注意力） | 英文最强；提供独立单语模型（**含中文普通话**、日、韩、阿、越等） | 新流式版 **MIT**（旧版非英非流式为社区非商协议，须核对模型卡） |
| **Zipformer**（k2 / Icefall） | Small ~数十 MB 级 ONNX | **Sherpa-ONNX**（C++/Java/Swift/WASM） | 嵌入式设备、老旧手机 CPU | CPU 毫秒级稳定输出，内存占用恒定 | **原生因果真流式**（Transducer） | 中英双语及多语专用模型齐全 | **Apache 2.0**（运行时及主流权重） |
| **Whisper large-v3-turbo**（及 Small/Base） | 809M；`whisper.cpp` Q5_0 约 **~570MB**（Small ~190MB） | `whisper.cpp`（Metal/CPU/WASM）、`Transformers.js`（WebGPU） | 现代手机/Mac/浏览器 WebGPU | Mac Metal 上极快；纯低配 CPU 较慢且按 30s 窗口计算 | 原生非流式（需靠 VAD+滑窗做伪流式） | **99+ 语种**通用兜底，中文可用但略逊国产专精模型 | **MIT** |
| **Parakeet TDT 0.6B v3**（NVIDIA） | 600M（ONNX 量化后可跑 CPU） | Sherpa-ONNX / ONNX / NeMo | 中高端 CPU 或 1–2GB 显存 | 吞吐极高，桌面 CPU 也能飞快听写 | 支持流式（另有 120M Realtime EOU 极速版） | **25 种欧洲语言**（**不含中文**） | **CC-BY-4.0**（可商用） |
| **Paraformer-zh / Streaming**（FunASR） | ~220M | Sherpa-ONNX / FunASR ONNX | 普通桌面/手机 CPU | 非自回归低延迟，流式版稳定实时 | 提供专门流式版本 | **中文工业级主力**，抗噪与热词成熟 | **MIT / Apache 2.0**（按具体模型卡） |

### 2.2 客户端落地的三大核心运行时

1. **`Sherpa-ONNX`（iOS / Android / 嵌入式 / 桌面端首选）**：和 TTS 侧一样，`k2-fsa/sherpa-onnx` 是目前移动端离线语音最省心的统一底座——一个 C++ 库同时集成 **Silero/TEN VAD + Zipformer / SenseVoice / Moonshine / Paraformer / Whisper + 标点恢复 + 说话人识别**，支持离线无网全链路。
2. **`whisper.cpp`（Mac / Windows / Linux 桌面听写工具首选）**：零 Python 依赖的 C/C++ 实现，对 Apple Silicon Metal、CoreML 和 AVX/NEON 优化极深，搭配 Q5_0 量化版 `large-v3-turbo` 是目前个人桌面本地听写（如会议录音、语音输入法）最稳的方案。
3. **`Transformers.js` + WebGPU（浏览器纯前端）**：2026 年在 Chrome/Edge 上通过 WebGPU 运行 Whisper / Moonshine 已进入可用阶段，适合隐私极度敏感、不希望音频离开用户浏览器的 Web 应用（需注意首次下载数百 MB 权重时做好 IndexedDB 缓存与 WASM 回退）。

---

## 三、服务端自部署开源 ASR 模型

服务端部署拥有独立 GPU（2GB–24GB+ VRAM），重点追求**极限识别准确率（噪音/方言/中英混排）、高并发批处理吞吐、极低流式首字延迟**，以及**完整的多人会议转写能力**。

### 3.1 主流自部署模型深度对比

| 模型 | 参数规模 | 典型显存需求（推理） | 典型延迟 / 吞吐 | 流式能力 | 语言与中文表现 | 核心卖点 | 协议 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3-ASR**（0.6B / 1.7B） | **0.6B / 1.7B**（另配 0.6B ForcedAligner） | 0.6B FP16 约 **2 GB**；1.7B 约 **4–6 GB** | 0.6B 平均 TTFT **~92ms**；128 并发下可 1 秒处理 2000 秒音频 | **原生离线+流式一体** | **52 语种/方言**（含 **22 种中文方言**），中文与混排顶尖 | 强抗噪、支持歌声识别、配套词级时间戳对齐器、原生支持 vLLM | **Apache 2.0** |
| **FireRedASR**（AED / LLM） | AED **1.1B** / LLM **8.3B** | AED 约 3–4GB；LLM 约 16–20GB | AED 兼顾速度与精度；LLM 偏离线高精度 | 离线批处理为主 | **中文普通话 SOTA 级**（AISHELL 等榜单领先） | 专注中文极限准确率，适合质检、字幕与高标准转写 | **Apache 2.0** |
| **FunASR**（Paraformer / LLM 套件） | 220M 起 | **1–4 GB**（极省显存） | 非自回归极速，生产吞吐极高 | **成熟双模式流式**（实时出字+句末纠错） | **中文工业落地最成熟** | **热词定制（Hotword）**、内置 VAD、标点恢复、时间戳、说话人分离全家桶 | **MIT / Apache 2.0**（按子模型核对） |
| **Whisper large-v3 / v3-turbo**（`faster-whisper` / `WhisperX`） | 1.55B / 809M | INT8 量化约 **2–4 GB**（Turbo 更省） | `faster-whisper` 比原版省 3–4 倍显存，批处理快数倍 | 原生非流式（需配合 VAD 切段） | **99+ 语种**覆盖最广，小语种兜底之王 | 生态最成熟；配合 `WhisperX` 一步拿到词级时间戳 + 说话人分离 | **MIT** |
| **NVIDIA Parakeet TDT 0.6B v3** | **0.6B** | **1–2 GB** | 批处理吞吐天花板（GPU 上可达数千倍实时速 RTFx） | 支持流式（120M EOU 版延迟 **80–160ms**） | **25 种欧洲语言**（不含中文） | 极低显存 + 恐怖吞吐，欧美语系长音频批处理性价比之王 | **CC-BY-4.0** |
| **NVIDIA Nemotron Speech Streaming** | **0.6B** | **2–4 GB** | Cache-aware 真流式，可调 **80ms–1120ms** chunk，首字可 **<100ms** | **专为实时语音 Agent 打造的真流式** | 英文及多语扩展 | 单张 H100 可顶数百路实时流，延迟与精度按 chunk 自由权衡 | **OpenMDW-1.1**（需核对条款） |
| **NVIDIA Canary-Qwen-2.5B** | **2.5B**（FastConformer + Qwen3-1.7B） | 6–8 GB+ | 高端卡可达 400x 实时吞吐 | 离线/批处理为主 | 英文精度 SOTA（约 5.6% WER 口径） | **语音转写 + 下游摘要/问答一体化**（SALM 架构） | **CC-BY-4.0** |
| **Mistral Voxtral Mini 4B Realtime** | **~4B** | ~8–10 GB（量化更低） | 可配置流式延迟（典型约 **~480ms**） | **原生实时流式** | 多语种（欧美为主） | 面向实时语音代理，长上下文理解能力强 | **Apache 2.0** |
| **Kyutai STT**（1B / 2.6B） | 1B（英法）/ 2.6B（英） | 3–8 GB | 延迟流架构，低延迟实时输出 | **原生延迟流（Delayed Streams）** | 英文 / 法文 | **内置语义 VAD**（能听懂用户话没说完，减少打断抢话） | **CC-BY-4.0** |

---

## 四、设备需求分档、延迟拆解与完整生产流水线

### 4.1 四档硬件配置对照表

| 硬件档位 | 典型设备 | 推荐跑哪些模型 | 典型能力边界 |
| :--- | :--- | :--- | :--- |
| **L1：纯端侧轻量设备** | 手机、树莓派 4/5、浏览器 | SenseVoice-Small (INT8)、Moonshine v2 Tiny/Small、Zipformer | 单路实时离线转写，零网费、隐私全留端侧 |
| **L2：桌面 / Apple Silicon** | MacBook M1–M5（16GB+）、普通 PC | `whisper.cpp` (v3-turbo Q5_0)、Moonshine Medium、Parakeet ONNX、Qwen3-ASR 0.6B | 个人本地会议转写、离线语音输入法、隐私敏感办公 |
| **L3：单卡消费级 / 入门云卡** | RTX 3060 12G / 4060 Ti 16G / L4 24G / 4090 | Qwen3-ASR (0.6B/1.7B)、FunASR 全家桶、WhisperX + pyannote、Parakeet TDT v3、FireRedASR-AED | 单卡即可支撑数十路实时流或极速批量转写几百小时历史录音 |
| **L4：高并发生产集群** | L40S / A100 / H100 + vLLM / Triton / NIM | Qwen3-ASR (vLLM 128 并发)、Nemotron Speech Streaming、Canary-Qwen-2.5B | 百路级并发电话客服、直播实时字幕、企业级音频中台 |

### 4.2 延迟拆解：离线看 RTFx，实时交互看 TTFP / TTF

新手选 ASR 最容易把“离线批处理速度”当成“实时语音延迟”：

- **RTF / RTFx（离线吞吐指标）**：`RTF = 处理耗时 ÷ 音频时长`，`RTFx = 1 ÷ RTF`。比如 60 秒录音 0.3 秒转完，就是 RTF = 0.005（200x 实时速）。它决定你**批量转写历史录音省不省显卡钱**，但不等于实时聊天快。
- **TTFP（Time to First Partial，首字临时延迟）**：用户刚开口说话，屏幕上蹦出第一个（可能还会修改的）临时字需要多久——通常看 **80–300ms**。
- **TTF（Time to Final，说完定稿延迟）**：用户停嘴后，系统确认“他说完了（EOU/VAD 判停）”并给出最终定稿文本的耗时——这才是真正卡住语音 Agent 回复速度的瓶颈。

```mermaid
sequenceDiagram
    participant U as 用户说话
    participant V as VAD / 语义判停（Silero / TEN / EOU）
    participant A as ASR 引擎
    participant P as 后处理（标点 / ITN / 热词）
    participant L as 下游 LLM / 业务

    U->>V: 持续发送 20-80ms 音频帧
    V->>A: 检测到人声，实时推流
    Note over A: ① 真流式（Qwen3-ASR/Nemotron/Moonshine/Zipformer）<br/>边听边解码，TTFP 约 80-200ms<br/>② 伪流式（Whisper）需攒满窗口或反复重算，尾延迟高且费算力
    A-->>L: 持续吐出 Partial 临时字幕
    U->>V: 停止说话（静音 200-500ms 或语义 EOU 判停）
    V->>A: 触发句末定稿
    A->>P: 输出最终文本（TTF 约 100-350ms）
    P->>L: 带标点与数字规范化的定稿文本送入 LLM
```

### 4.3 生产级 ASR 流水线：千万别只部署一个裸模型

直接拿一段 1 小时会议录音扔进裸 Whisper，你会收获满屏“感谢观看、字幕由社区提供”的静音幻觉，还分不清谁说了哪句话。工业级自部署 ASR 通常由 5 层拼装：

1. **前置降噪与 VAD（语音活动检测）**：必配 **Silero VAD** 或 **TEN VAD**，把静音、键盘声、空白段先切掉，能直接把 Whisper 幻觉率砍掉大半并节省 30%–60% 算力。
2. **核心 ASR 引擎**：按语种与实时性选择 Qwen3-ASR / FunASR / Parakeet / Nemotron / `faster-whisper`。
3. **热词偏置（Hotword / Contextual Biasing）与 ITN**：把公司名、产品型号、人名注入识别词表（FunASR 原生很强，LLM 类 ASR 如 Qwen3-ASR 可通过 Prompt 上下文引导）；用 ITN（逆文本规范化）把“二零二六年百分之三点五”自动规整为“2026年 3.5%”。
4. **词级时间戳与说话人分离（Diarization）**：需要会议纪要或字幕卡点时，串联 **Qwen3-ForcedAligner-0.6B** / **WhisperX（wav2vec2 对齐）** + **pyannote.audio**（或 FunASR 内置 CAM++ 声纹分离）。
5. **统一服务封装**：对外暴露 OpenAI 兼容接口（`/v1/audio/transcriptions` + WebSocket 流式），中小团队可用 **Speaches**（原 faster-whisper-server）或 **FunASR Runtime**，高并发 LLM-ASR 直接上 **vLLM**，Transducer 类模型上 **NVIDIA Triton / NIM**。

---

## 五、多人同时说话（重叠语音 / 会议抢话）：专项基准与开源解法

多人同时开口在语音领域被称为**重叠语音（Overlapping Speech / 鸡尾酒会问题）**。必须先明确一个工程前提：**绝大多数常规开源 ASR（Whisper、Moonshine、普通单路 SenseVoice / Parakeet）遇到两人同时说话都会明显翻车**——通常会直接吞掉声音较轻的一方，或者把两句话拼成乱码。

### 5.1 专项评测指标与公开 Benchmark

多人抢话不能只用普通 WER（分不清是谁说的话），行业采用专门的会议级指标与开源评测工具 **MeetEval**（[fgnt/meeteval](https://github.com/fgnt/meeteval)）：

- **cpWER / tcpWER**（带说话人归属与时间窗约束的词错率）：不仅要求听对字，还要求每个字归属到正确说话人且时间边界不能漂移；
- **tcORC-WER**：用于诊断“字听对了但人分错了”的辅助指标；
- **DER（说话人日志错误率）**：须看**包含重叠段（Include Overlap）**的严格口径，跳过重叠段测出来的 DER 会虚高。

| 基准 / 赛道 | 语言 | 真实难度与特征 | 定位 |
| :--- | :--- | :--- | :--- |
| **CHiME-8 (DASR) & NOTSOFAR-1** | 英文 | 微软牵头，约 280 场真实会议室录音、最多 8 人同时抢话、单设备远场混响 | 目前国际最权威的多人重叠语音硬核基准 |
| **AliMeeting** | **中文** | 约 120 小时真实中文多人会议，含高比例抢话重叠、8 麦阵列与近场耳麦对照 | **中文会议与重叠语音必看基准**（ICASSP M2MeT 竞赛考卷） |
| **AISHELL-4** | **中文** | 约 120 小时真实中文会议室 8 通道环形麦阵列录音 | 专测中文前端语音分离、增强、日志与多说话人 ASR |
| **AMI Meeting Corpus** | 英文 | 100 小时经典多人会议语料 | 学术界和开源框架常用历史对照基线 |
| **Voice Arena（Multi-speaker 轨）** | 多语 | 真实多人对话与会议转写（OI-WER / CER） | 偏实战产品的公开在线榜单（[voicearena.com](https://voicearena.com)） |

### 5.2 开源工程解法（按实战性价比排序）

1. **最优解——物理分轨（能分轨就别硬扛软件）**：线上会议（WebRTC / LiveKit / 飞书 / 客服双声道）严禁先混成单声道再识别，直接按参会人或左右声道各自送入 ASR，重叠问题直接归零。
2. **线下单麦开源主力——分离 + 重叠感知日志 + ASR 级联**：
   - **人声分离**：单通道多人声拆轨主力选 **MossFormer2**（将混叠语音分离为多条独立音轨）；
   - **重叠感知说话人日志（OSD + Diarization）**：通用最稳选 **pyannote.audio (Community-1)**（不限人数、语言无关、内置重叠检测）；需要低延迟实时流式选 **NVIDIA NeMo Sortformer / Nemotron 3 Diarization**（端到端架构，支持最多 8 人同时发声）；中文生态可用阿里 **3D-Speaker**；
   - **核心转写**：将分离后的清晰音轨送入 Qwen3-ASR / FunASR / Parakeet。
3. **线下会议室硬件方案——多麦阵列**：可控硬件环境优先上 4/8 麦环形阵列做波束成形（Beamforming）与声源定位，按物理方向先分开人声，稳定性远超纯单麦软件分离。
4. **前沿端到端联合方案**：如 SOT（序列化输出训练）或联合说话人归属 ASR，把“判人 + 转写”合在一个模型内完成；但在 3 人以上长时间抢话的嘈杂单麦场景中，目前仍不如“分轨 / 多麦 / 前端分离”可靠。

> **真实能力边界**：单麦录音遇到 **2 人短暂插话**，开源 `MossFormer2 + pyannote/Sortformer + Qwen3-ASR/FunASR` 已能做到很实用；但如果单个普通麦克风摆在桌中、**4–5 人同时吵架式抢话**，目前所有纯软件方案都会大幅掉点（cpWER 往往飙到 20%–40%+），应优先从收音硬件侧解决。

---

## 六、核心评估指标与公开权威 Benchmark

### 6.1 选 ASR 必核对的 7 组指标

| 指标维度 | 核心参数 | 通俗解释 | 工程注意事项 |
| :--- | :--- | :--- | :--- |
| **1. 基础准确率** | **WER**（英文词错率）、**CER**（中文字错率）、**mTER** | 听错、漏听、多听的比例，越低越好 | 干净朗读库（如 LibriSpeech）已经卷到失真，必须看**真实对话、电话窄带（8kHz）、远场拾音与带背景噪音**的误差 |
| **2. 幻觉与抗噪稳定性** | 静音幻觉率、长音频循环复读率、SNR 抗噪衰减 | 没人说话时会不会自己编台词，音乐/杂音里会不会崩 | Whisper 系必须配 VAD；LLM-ASR（如 Qwen3-ASR）抗噪与防幻觉表现明显好于传统编码器-解码器 |
| **3. 语言与混排能力** | 语种覆盖、**Code-Switching（中英混排）**、方言鲁棒性 | 一句话里夹英文缩写（如“拉个 PR 跑下 CI”）能不能同时听对 | 很多纯英文榜第一的模型（Parakeet/Canary）根本不支持中文；国内职场业务必测中英混排与地方口音 |
| **4. 专有名词可控性** | **Hotword 热词召回率**、Prompt 上下文偏置 | 行业黑话、内部产品名、人名能不能强行纠对 | 客服、医疗、金融、工业场景下，热词召回率往往比通用 WER 重要得多 |
| **5. 延迟与判停体验** | **TTFP**、**TTF**、**EOU（话轮结束检测）**、**RTFx** | 边说边出字快不快、说完等多久才回应、会不会老打断用户 | 语音 Agent 重点看 **VAD/EOU + 流式 ASR 总延迟**，离线转写重点看单卡 **RTFx** |
| **6. 附加结构化能力** | 标点与大小写、ITN 数字格式、词级时间戳、说话人分离（DER）、情绪/声音事件 | 转出来的字能不能直接给下游用，还是只给一坨没标点的纯文本 | SenseVoice 自带情绪/事件；FunASR 自带标点/热词/分离；Qwen3-ASR 配套 ForcedAligner |
| **7. 协议与数据合规** | 代码 License vs 权重 License、离线私有化 | 能不能免费商用、录音能否完全不出内网 | 注意区分 **Apache 2.0 / MIT / CC-BY-4.0** 与带限制条款的协议（如 Moonshine 旧版非英模型、部分商业 SDK 权重） |

### 6.2 公开权威 Benchmark 与排行榜索引

| 类别 | 平台 / 基准 | 入口链接 | 核心测什么 | 适用价值与局限 |
| :--- | :--- | :--- | :--- | :--- |
| **开源 ASR 总榜** | **Hugging Face Open ASR Leaderboard** | [hf-audio/open_asr_leaderboard](https://huggingface.co/spaces/hf-audio/open_asr_leaderboard) | 多数据集（含长音频、噪音与多语轨道）WER + RTFx | 目前开源 ASR 最权威的统一复现榜单；英文权重仍偏高 |
| **生产综合榜** | **Artificial Analysis Speech-to-Text** | [Speech-to-Text Leaderboard](https://artificialanalysis.ai/models/speech-to-text) | 准确率（WER）+ 速度（RTF / 延迟）+ 成本，分流式与非流式 | 最适合做“开源自部署 vs 商业 API”的性价比与速度对标 |
| **真实场景语音擂台** | **Voice Arena** | [voicearena.com](https://voicearena.com) | 对话式 ASR、多人说话、听写等实战任务（OI-WER / CER） | 更贴近真实对话和复杂声学环境 |
| **细粒度错误率榜** | **SpeechColab Leaderboard** | 见论文与开源仓（mTER 基准） | 引入 **mTER**，修正传统 WER 对标点、大小写与同义词的误伤 | 比原始 WER 更能反映实际阅读与下游 LLM 理解质量 |
| **语音 Agent 实时延迟榜** | **Coval / Openbenchmarks** | 见各平台实时语音评测报告 | 专注 **TTFP（首字临时）** 与 **TTF（最终定稿）** 端到端延迟 | 做实时语音客服 / 电话 Agent 时的核心参考 |
| **中文通用评测集** | **AISHELL-1/2、WenetSpeech、FLEURS (zh)** | 各国产开源模型技术报告标准对标集 | 中文普通话、多领域真实音频与中英/方言 CER | 选中文 ASR（Qwen3-ASR、FireRedASR、FunASR、SenseVoice）必看口径 |
| **多人重叠语音评测集** | **CHiME-8 / NOTSOFAR-1、AliMeeting、AISHELL-4** | 搭配 [MeetEval](https://github.com/fgnt/meeteval) 计算 cpWER / tcpWER / DER | 真实会议室远场混响、高比例抢话重叠与多人归属 | 做多人线下会议转写、庭审/访谈记录必测口径 |

---

## 七、按真实业务场景直接拍板的选型矩阵

| 你的业务场景 | 首选方案 | 备选方案 | 关键取舍与避坑提醒 |
| :--- | :--- | :--- | :--- |
| **1. 手机 App / 嵌入式离线中文听写** | **SenseVoice-Small** 或 **Zipformer** + **Sherpa-ONNX** | **Moonshine v2**（纯 CPU 流式） | 需要边说边出字选 Zipformer/Moonshine；短语音指令+情绪检测选 SenseVoice |
| **2. 实时中文/多语 AI 语音客服（商用）** | **Qwen3-ASR (0.6B/1.7B) + vLLM** | **FunASR 流式 Paraformer**（强热词需求） | 务必搭配 **Silero VAD / TEN VAD**；方言和强噪音场景优先 Qwen3-ASR |
| **3. 实时英文 AI 电话 / 语音 Agent** | **NVIDIA Nemotron Speech Streaming** | **Kyutai STT (1B)** / **Mistral Voxtral Mini 4B Realtime** | Nemotron 支持 80ms 级超低延迟 chunk；Kyutai 内置语义 VAD 减少抢话 |
| **4. 常规会议录音批量转写 + 区分说话人** | **Silero VAD + Qwen3-ASR (+ ForcedAligner) + pyannote.audio** | **WhisperX**（多语开箱即用）/ **FunASR**（中文一体） | 长会议录音一定要先过 VAD 再做说话人分离，避免静音幻觉与时间漂移 |
| **5. 高抢话比例多人会议 / 访谈（单麦线下）** | **MossFormer2 分离 + pyannote (Community-1) / Sortformer + Qwen3-ASR** | 阿里 **3D-Speaker + FunASR**（中文）；可控硬件优先上 4/8 麦阵列 | 线上会议务必按人分轨跳过混音；单麦 4–5 人同时抢话软件上限有限 |
| **6. 欧美语系海量历史音频批处理（省钱）** | **NVIDIA Parakeet TDT 0.6B v3** | `faster-whisper` (`large-v3-turbo` INT8) | 单卡吞吐极高且 CC-BY-4.0 可商用；若含中文/日韩则换 Qwen3-ASR |
| **7. 中文极限高精度字幕 / 语音质检** | **FireRedASR (AED 1.1B / LLM 8.3B)** | **Qwen3-ASR-1.7B** | FireRedASR-AED 性价比高，8.3B LLM 版追求极限离线准确率 |
| **8. 个人 Mac / 隐私桌面本地听写** | **`whisper.cpp` (`large-v3-turbo` Q5_0)** | **MLX-Audio + Qwen3-ASR / SenseVoice** | 全离线零成本，Metal 加速流畅；日常纯中文办公可优先试 Qwen3-ASR / SenseVoice |
| **9. 浏览器纯前端无后端转写** | **`Transformers.js` (WebGPU) + Whisper / Moonshine** | `whisper.cpp` (WASM) | 做好模型分片缓存与 WASM 兜底，长录音分段送入防浏览器内存溢出 |
