---
title: "开源 TTS 模型全景调研：客户端与自部署选型、硬件需求、延迟与核心指标"
description: "梳理 2026 年主流开源 TTS 模型，按客户端离线运行与服务端自部署两条路线对比设备需求、TTFA/RTF 延迟、采样率、音色克隆、可控性与商用协议。"
tags: ["多模态与语音", "开源 TTS", "选型对比"]
date: "2026-12-17"
---

# 开源 TTS 模型全景调研：客户端与自部署选型、硬件需求、延迟与核心指标

> 研究日期：2026-12-17｜范围：2024–2026 年主流开源 / 开放权重 TTS 模型与推理运行时。本文综合官方仓库、模型卡与社区公开基准整理，未在本机逐一部署同卡实测；不同推理后端（原生 PyTorch vs ONNX / vLLM-Omni / TensorRT-LLM）及量化精度下延迟会有 2–5 倍波动，生产上线前应结合业务语料实测。

## 核心结论

- **客户端 / 端侧离线（无独显）**：中英兼顾且自然度最佳首选 **Kokoro-82M**（Apache 2.0，INT8 ONNX 约 114MB）；极低配置 / 嵌入式 / 树莓派首选 **Piper** 或 **KittenTTS**（<25MB）；纯英文超低延迟交互看 **Phonon-31M**（CPU 首包 30–100ms，M5 可低至 ~7ms）；需要端侧多语或轻量克隆可评估 **Supertonic 3**（31 语种、44.1kHz，注意 OpenRAIL-M 限制）与 **ZONOS3-Mini**（MoE 100M 激活参数，Apache 2.0）。跨平台离线封装统一用 **Sherpa-ONNX**，Apple Silicon 本地直跑用 **MLX-Audio**。
- **服务端自部署（独立 GPU）**：中文 + 多语种实时语音 Agent 与商业落地首选 **Qwen3-TTS**（Apache 2.0，0.6B/1.7B，4–8GB 显存，首包 ~97ms）与 **CosyVoice 2/3**（Apache 2.0，0.5B，4–8GB 显存，首包 ~150ms，18+ 中文方言）；48kHz 录音棚音质与 30 语种选 **VoxCPM2**（Apache 2.0，2B，~8GB 显存）；影视配音卡时长与多音字纠错看 **IndexTTS2/2.5**；英文轻量低延迟看 **Chatterbox**（MIT）、**VibeVoice-Realtime**（MIT）与 **Orpheus**（Apache 2.0）。
- **避坑铁律**：实时交互盯 **TTFA（首包延迟）+ 文本输入流式 + 并发批处理（vLLM-Omni / TRT-LLM）**，配音生产盯 **WER/CER（错字率）、SIM（克隆相似度）与采样率**；商用前必须分开核对**代码协议与权重协议**（如 F5-TTS、Fish Speech 权重均非商用）。

---

## 一、定位与全景分层：为什么开源 TTS 分成“端侧”和“服务端”两套世界

用最直白的话说，开源 TTS 就像汽车里的“代步小电车”和“重型影棚房车”：

- **端侧模型（15M–100M 级为主）**：大多基于 VITS、StyleTTS2 或超轻量编码器，追求**安装包小（几十到一百多 MB）、纯 CPU 就能比说话更快、离线零网费**。代价通常是音色固定（少见零样本克隆）、极端情绪与副语言表现偏弱。
- **服务端大模型（0.5B–5B 级为主）**：大多采用 **Speech-LLM（自回归音频 Token）** 或 **免 Tokenizer 扩散自回归 / Flow Matching** 架构，借助 4GB–24GB 显存换取**3 秒零样本音色克隆、自然语言控情绪、方言与多语切换、48kHz 录音棚级质感**，甚至能直接接在大语言模型（LLM）后面“边吐字、边发声”。

```mermaid
flowchart TD
    Start["TTS 选型起点：先看运行位置与硬件"] --> Client["客户端 / 端侧离线<br/>无独立显卡（手机/浏览器/桌面/IoT）"]
    Start --> LocalMac["Apple Silicon 本地<br/>M1-M5 统一内存（MLX-Audio）"]
    Start --> Server["服务端自部署<br/>独立 NVIDIA GPU（4GB-24GB+）"]

    Client --> C1["中英均衡自然度：Kokoro-82M"]
    Client --> C2["极低算力/超小体积：Piper / KittenTTS"]
    Client --> C3["纯英极速流式：Phonon-31M / Pocket TTS"]
    Client --> C4["端侧多语/克隆：Supertonic 3 / ZONOS3-Mini"]
    Client --> C5["跨端统一运行时：Sherpa-ONNX"]

    LocalMac --> M1["可流畅跑 Kokoro / Qwen3-TTS / VoxCPM2（量化）"]

    Server --> S1["实时语音 Agent（中英+商用）：Qwen3-TTS / CosyVoice 2&3"]
    Server --> S2["48kHz 高保真 & 30 语种：VoxCPM2"]
    Server --> S3["影视配音/卡时长/情绪精控：IndexTTS2 / GPT-SoVITS"]
    Server --> S4["英文低延迟 & 对话播客：Chatterbox / VibeVoice / Orpheus / Dia2"]
    Server --> S5["高并发生产加速：vLLM-Omni / TensorRT-LLM / SGLang"]
```

---

## 二、客户端 / 端侧可运行的开源 TTS 模型

所谓“能在客户端跑”，工程上有三条硬门槛：**模型磁盘体积不能太大**（否则 App 包体或网页首载不可接受）、**不依赖 CUDA 独立显卡**（靠 CPU、手机 NPU/Metal 或浏览器 WebGPU/WASM 运行）、**合成速度至少快于播放速度（RTF < 1.0）**。

### 2.1 主流客户端 / 端侧模型对比

| 模型 | 参数量 / 常见体积 | 运行形态 | 最低硬件门槛 | 典型延迟（TTFA / RTF） | 语言与中文支持 | 零样本克隆 | 采样率 | 协议（代码 / 权重） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Kokoro-82M**（含 v1.1-zh） | 82M；ONNX INT8 约 114MB（+音色包 ~53MB） | ONNX / WebGPU / WASM / Python / Sherpa-ONNX | 普通 x86/ARM CPU、512MB–1GB RAM | 现代 CPU 常见 RTF 0.2–0.6（快于实时）；GPU 单句 <100–200ms | 8+ 语种；`v1.1-zh` 专门强化中英混合 | 不支持（内置多预设音色） | 24 kHz | **Apache 2.0**（商用友好） |
| **Piper TTS** | 极轻 VITS；单音色 ONNX 约 15–65MB | ONNX Runtime / C++ CLI / Sherpa-ONNX / WASM | 树莓派 4、老旧手机、单核 CPU | CPU 上极快，RTF 常低至 0.05–0.2，TTFA 几十毫秒级 | 30+ 语种（含中文音色，但中文韵律偏机械） | 不支持（按音色包分发） | 16 / 22.05 kHz | MIT / GPL（需核对各音色包独立许可） |
| **KittenTTS**（Nano / Micro / Mini） | 15M–80M；Nano INT8 约 23–25MB | 单文件 ONNX / WASM / WebGPU | 低配手机、浏览器插件、嵌入式设备 | 短句 CPU 几十到百毫秒级，极低内存开销 | 英文为主 | 不支持 | 24 kHz | 开源（使用前按仓库最新权重条款核对） |
| **Phonon-31M**（Gradium） | 主干 31M（含 Tokenizer ~41M） | CPU Native / WebGPU / WASM（`xn-ptts`） | 笔记本 / 手机 / 树莓派 CPU | **极低**：普通 CPU TTFA 30–100ms，MacBook M5 实测可低至 ~7ms | **仅英文**（多语 40M 版为非商用） | 轻量预设/限定 | 24 kHz | 31M 英文版 **Apache 2.0**；40M 多语版 **CC-BY-NC** |
| **Pocket TTS**（Kyutai） | ~100M | PyTorch CPU / 社区 ONNX 导出（WASM） | 现代桌面/移动端强单核 CPU | CPU 实时，TTFA 约 ~100ms | 7 种欧洲语言（英/法/西/葡/意/德/荷，**不含中文**） | **支持** | 24 kHz | **MIT**（商用友好） |
| **Supertonic 3**（Supertone） | ~99M；ONNX 约 ~100MB | 原生 CPU-only ONNX Runtime | 手机 CPU / 桌面 CPU | 极速流式，端侧基准常快于 Kokoro（步数越少越快但略显合成感） | **31 语种**（多语覆盖极广） | 有限/按模型规格 | **44.1 kHz** | **BigScience OpenRAIL-M**（含用途约束） |
| **ZONOS3-Mini**（Zyphra） | MoE 800M 总 / **100M 激活** | GPU / CPU / 浏览器 WebGPU | M 系列笔记本、旗舰手机或 6GB 独显 | M3 Air TTFA <150ms；Pixel 9 浏览器端 <570ms | **43 语种** | **支持**（兼情感/语速控制） | 高清语音 | **Apache 2.0**（商用友好） |
| **NeuTTS Air**（Neuphonic） | ~700M 级骨干（量化后端侧可跑） | CPU 本地推理 / 边缘设备 | 中高端笔记本或较强 ARM 设备 | CPU 可达实时级 | 英文为主 | 支持 | 24 kHz | `neutts-air` 为 **Apache 2.0**（同系 Nano 版有营收上限条款） |
| **MeloTTS** | 约 162MB 级 | Python / Sherpa-ONNX / CPU | 普通桌面与手机 CPU | CPU 实时，介于 Piper 与 Kokoro 之间 | 中、英、日、韩、西、法（支持中英夹杂） | 不支持 | 44.1 kHz | MIT |

### 2.2 客户端落地的三个关键工程事实

1. **App（iOS / Android / 桌面端）首选封装层是 `Sherpa-ONNX`**：不要自己从零把 Python 推理代码搬到移动端。`k2-fsa/sherpa-onnx` 已经用 C++ / ONNX Runtime 把 VITS（含 Piper）、Matcha-TTS、Kokoro、MeloTTS、KittenTTS 打包好了 Android/iOS/macOS/Windows/Linux/WASM SDK，还能和离线 ASR（语音识别）+ VAD（语音活动检测）合在一个包里。
2. **浏览器纯前端跑 TTS 的真实门槛不是算力，而是“首载体积与兼容兜底”**：
   - **WebGPU** 能把 Kokoro、ZONOS3-Mini 加速到流畅可用，但部分模型导出 ONNX 到 `onnxruntime-web` 时需要改写不支持的算子（例如 `ConvTranspose` 上采样层）；
   - 没有 WebGPU 的设备必须回退到多线程 **WASM**，这就要求页面开启 COOP/COEP（Cross-Origin Isolation）才能用 `SharedArrayBuffer`；
   - 100MB+ 的模型文件建议走 IndexedDB / Cache API 持久化缓存，并配分片加载进度条，否则用户首次打开会等十几秒。
3. **Apple Silicon（M1–M5）属于“半服务端特权客户端”**：依托统一内存与 `mlx-audio`，Mac 笔记本不仅能毫秒级跑 Kokoro，还能直接离线跑量化后的 **Qwen3-TTS**、**CosyVoice** 甚至 **VoxCPM2**，非常适合桌面端本地 AI 助手与个人创作工具。

---

## 三、服务端自部署开源 TTS 模型

服务端自部署的核心优势是拥有 **NVIDIA 独立显卡（4GB–24GB+ VRAM）**，可以解锁高质量零样本音色克隆、自然语言风格指令、精准时长控制、长文稳定性和高并发流式输出。

### 3.1 主流自部署模型深度对比

| 模型 | 参数规模 | 典型显存需求（推理） | 典型延迟（TTFA / RTF） | 流式能力 | 语言与中文表现 | 核心卖点 | 采样率 | 协议（代码 / 权重） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3-TTS**（通义千问） | **0.6B / 1.7B** | 0.6B 约 **4GB**；1.7B 约 **8GB** | 首包可低至 **~97ms**（双轨流式） | **双流式**（文本流式入 + 音频流式出） | 10 大主流语种 + 多方言，**中文极强** | 12Hz 高压缩 Tokenizer、3 秒克隆、自然语言 Voice Design 造音色、情感指令 | 24 kHz | **Apache 2.0**（商用友好） |
| **CosyVoice 2 / 3**（阿里 FunAudioLLM） | **0.5B**（Qwen2.5-0.5B 骨干） | **4–8 GB** | 首包约 **~150ms** | **双流式**（双向流式成熟） | 9 语种 + **18+ 种中文方言**，中文工业级 | 百万小时训练（v3）、跨语种克隆、方言与笑声等细粒度指令、vLLM / TRT-LLM 生态成熟 | 24 kHz | **Apache 2.0**（商用友好） |
| **VoxCPM2**（OpenBMB） | **2B** | 约 **8 GB** | RTX 4090 原生 RTF ~0.30；vLLM-Omni / Nano-VLLM 可压至 **~0.13** | 支持实时流式 | **30 语种 + 9 种中文方言** | **免 Tokenizer 连续表征**（LocDiT 扩散自回归）、48kHz 录音棚级、支持造音色 + 控情绪克隆 | **48 kHz** | **Apache 2.0**（商用友好） |
| **IndexTTS2 / 2.5**（B 站） | GPT 主干 ~0.8B（全栈 ~1.51B） | 约 **6 GB** | 原生 AR 偏慢；**Faster IndexTTS-2**（TRT-LLM）支持流式加速 | 加速版支持流式与批处理 | 中、英、日、西、阿，**中文极强** | **毫秒级精准时长控制**（影视对口型）、拼音指定多音字发音、8 维情感向量解耦 | 22.05 kHz | **bilibili Model Use License**（商用前须细审条款） |
| **Chatterbox**（Resemble AI） | 350M（Turbo）/ 500M（原版 & 多语） | 优化后 **3–6 GB**（多语版建议 10GB+） | Turbo 版 **<200ms** | 支持低延迟流式 | 英文极强；Multilingual 支持多语 | 轻量、表现力强、内置不可听水印（Perth Watermark） | 24 kHz+ | **MIT**（商用友好） |
| **VibeVoice-Realtime**（Microsoft） | **0.5B** | 约 **3.6 GB**（4090 实测口径） | 首可听 Token 约 **200–300ms** | **原生文本输入流式**（贴合 LLM 首字即播） | 英文及多语实验 | 专为实时对话 Agent 架构，显存极省 | 24 kHz | **MIT**（商用友好） |
| **Orpheus TTS**（Canopy AI） | **3B**（Llama-3B 骨干） | GGUF 量化约 **8 GB**（FP16 需 12GB+） | 流式 **~100–200ms** | 支持输入/输出流式 | 英文为主（社区有多语微调） | 原生 `<laugh>`、`<sigh>` 等副语言标签，对话人味极浓，兼容 llama.cpp / vLLM | 24 kHz | **Apache 2.0**（商用友好） |
| **Dia / Dia2**（Nari Labs） | 1B / 1.6B / 2B | 4–8 GB（高并发建议 16GB+） | Dia2 延迟流式架构支持实时播报 | **Dia2 支持流式** | 英文为主 | **原生双人对话播客**（`[S1]`/`[S2]` 轮换、自动插话笑声咳嗽） | 44.1 kHz | **Apache 2.0**（商用友好） |
| **GPT-SoVITS v3 / v4** | ~407M（v3） | 推理轻量（4–6GB）；微调 8–14GB | 支持流式（依赖切句与版本） | 支持流式 | **中文 / 日文 / 英文极强** | 极少样本（5 秒零样本 / 1 分钟微调）即可获得极高相似度，二次元与定制音色社区最大 | 32–48 kHz（视版本） | **MIT**（商用友好） |
| **F5-TTS** | ~336M | **2–3 GB**（FP16 极省显存） | 非自回归整句生成快 | 支持分段流式（非原生 token 级） | 中英双语表现优秀 | Flow Matching 非自回归，不依赖复杂时长预测，部署极简 | 24 kHz | 代码 MIT / **权重 CC-BY-NC-4.0（禁商用）** |
| **Fish Speech / OpenAudio S1 & S2 Pro** | S2 Pro ~5B（4B Slow AR + 400M Fast AR） | 推荐 **16–24 GB**（高稳定流式） | 搭配 SGLang / TRT 可做低延迟流式 | 支持流式 | 中、英、日、韩等多语极强 | Dual-AR 架构、多角色多轮指令遵循与拟人天花板级表现 | **44.1 / 48 kHz** | **Fish Audio Research License / CC-BY-NC（禁商用）** |

> 补充：客户端小模型（如 **Kokoro-82M**、**Piper**）同样可以部署在**无 GPU 的廉价 CPU 云服务器**上提供高性价比内网 API，例如使用 `Kokoro-FastAPI` Docker 容器即可直接对外暴露 OpenAI 兼容的 `/v1/audio/speech` 接口，单台多核 CPU 或入门 GPU 就能顶住可观的日常播报流量。

---

## 四、设备需求分档与延迟深度拆解

### 4.1 四档硬件配置对照表

| 硬件档位 | 典型设备 | 能流畅跑哪些模型 | 预期体验与并发定位 |
| :--- | :--- | :--- | :--- |
| **L1：纯端侧轻量设备** | 手机（iOS/Android）、树莓派 4/5、浏览器 | Piper、KittenTTS、Kokoro-82M（INT8）、Phonon-31M、Supertonic 3 | 单路离线实时播放，零服务端成本 |
| **L2：桌面 / 统一内存本** | MacBook M1–M5（16GB+）、普通 x86 笔记本 | 全部 L1 模型 + MLX 版 Qwen3-TTS / CosyVoice / ZONOS3-Mini / VoxCPM2（量化） | 本地 AI 助手、个人创作、离线配音工作站 |
| **L3：入门 / 消费级独显** | RTX 3060 12G / 4060 Ti 16G / L4 24G / 4090 24G | Qwen3-TTS、CosyVoice 2/3、VoxCPM2、IndexTTS2、Chatterbox、VibeVoice、Orpheus（量化） | 单机 1–10+ 路实时流式对话，或中小团队内部配音服务 |
| **L4：生产高并发 GPU 节点** | A100 / L40S / H100 + vLLM-Omni / TRT-LLM / SGLang | Qwen3-TTS、CosyVoice 3、VoxCPM2、Faster IndexTTS-2、Orpheus、Fish Speech（研究场景） | 开启 Continuous Batching 后可支撑数十至百路级高并发语音流 |

### 4.2 拆解延迟：为什么模型标“97ms”，用户实际却感觉卡了 1 秒？

选型时最容易混淆两个速度指标，用“点外卖”来打比方：
- **TTFA（Time to First Audio，首包音频延迟）**：相当于“厨师端出第一口汤的时间”。实时语音聊天全靠它决定“卡不卡”。
- **RTF（Real-Time Factor，实时率）**：等于 `合成耗时 ÷ 音频时长`。比如生成 10 秒音频只花 2 秒，RTF = 0.2（相当于 5 倍实时速）。只要 **RTF < 1.0**，一边播一边生就不会断流；但高并发下必须把单请求 RTF 压到 **0.2 以下** 才有余量服务其他用户。

用户实际感受到的“总延迟”不是 TTS 一个环节决定的，而是一整条接力链：

```mermaid
sequenceDiagram
    participant U as 用户说话结束
    participant A as VAD + ASR（听懂）
    participant L as LLM（生成回复）
    participant T as TTS（合成语音）
    participant P as 客户端播放器

    U->>A: 静音检测 150-300ms + 识别 100-200ms
    A->>L: 首字生成 TTFT 200-500ms
    Note over L,T: 关键分水岭：<br/>① 传统 TTS 必须等 LLM 吐完一整句（再多等 300-800ms）<br/>② 文本流式 TTS（Qwen3-TTS/CosyVoice/VibeVoice）每来几个字就立刻开工
    L->>T: 文本流推送
    T->>P: TTS 首包 TTFA（CPU 30-150ms / GPU 97-300ms）
    P->>U: 音频缓冲 40-100ms 后开口说话
```

**工程上最值钱的降延迟技巧**：
1. 实时对话优先选支持**双向流式（Text-in + Audio-out Streaming）**的模型（Qwen3-TTS、CosyVoice 2/3、VibeVoice-Realtime），否则哪怕 TTS 自身只有 100ms，等 LLM 憋出第一个句号也会白白浪费半秒。
2. 服务端高并发**不要裸用单进程 FastAPI 包装 PyTorch**。普通 FastAPI 遇到 5 个并发请求会排队阻塞，导致尾延迟暴涨到 2–3 秒；生产环境应接入 **vLLM-Omni**（已支持 Qwen3-TTS、VoxCPM2 等的连续批处理）、**TensorRT-LLM**（CosyVoice、Faster IndexTTS-2）或 **SGLang**。
3. 协议层优先统一成 **OpenAI 兼容接口（`/v1/audio/speech` + WebSocket 流式）**，方便直接对接 LiveKit、Pipecat、Open WebUI 等语音代理框架，底层随时热切换模型。

---

## 五、除了设备和延迟，选 TTS 必看的核心指标与公开 Benchmark

### 5.1 六大核心评估指标

很多团队试听完两句 Demo 就拍板，上线后才在长文本、数字读法、多并发和法务合规上踩大坑。完整评估一个 TTS 模型，至少要核对以下 6 组指标：

| 指标维度 | 核心参数 / 基准 | 通俗解释 | 工程参考基线 / 注意事项 |
| :--- | :--- | :--- | :--- |
| **1. 音质与自然度** | **MOS**（人工 1–5 分）、**UTMOS**（AI 预测分）、**采样率**（16k / 24k / 48kHz） | 听起来像不像真人、声音清不清楚、有没有金属电音味 | 电话/语音指令 16–24kHz 足够；播客/视频配音优选 24–48kHz。UTMOS 在顶尖模型间区分度下降，关键决策仍需盲听抽检 |
| **2. 准确度与稳定性** | **WER**（英文词错率）、**CER**（中文字错率，常见基准 **Seed-TTS-Eval**）、**幻觉率** | 读得对不对，会不会吞字、复读、把“2026年”念错、长文后半段崩溃 | 重点测你的真实业务脏文本：**数字、金额、日期、英文缩写、URL、中英混排、专业术语与多音字**（TN 文本规范化往往比模型本身更影响体验） |
| **3. 音色克隆与一致性** | **SIM**（Speaker Similarity，WavLM 余弦相似度）、参考音频时长 | 像不像目标本人，长段落里音色会不会飘 | 零样本克隆通常需 3–10 秒**干净无混响、≥24kHz** 参考音；若要固定 IP 形象极致稳定，建议用 GPT-SoVITS 等做 1–5 分钟微调或提前固化 Speaker Embedding |
| **4. 表现力与可控性** | **情感/语速指令**、**副语言标签**（笑声/叹气/停顿）、**精确时长控制**、**拼音/音素纠错** | 能不能按导演要求演戏，能不能严丝合缝卡进视频字幕条 | 影视/动漫/游戏配音高度依赖**时长控制与多音字纠错**（IndexTTS2 强项）；聊天伴侣更看重**笑声停顿与情绪指令**（Qwen3-TTS / CosyVoice / Orpheus） |
| **5. 速度、内存与并发** | **TTFA**、**RTF**、**并发流数（QPS/Streams）**、**冷启动与包体大小** | 开口快不快、同时服务 20 人炸不炸、端侧占多大安装空间 | 实时语音 Agent 建议单路 **TTFA < 300ms、RTF < 0.3**；客户端离线包体通常希望控制在 **50–150MB** 以内 |
| **6. 协议合规与安全** | **代码 License vs 权重 License**、**训练数据合规**、**音频水印** | 能不能合法商用、会不会被告侵权、是否防范伪造诈骗 | **绝对不能只看 GitHub 仓库的 MIT/Apache 标志！** 必须点进 Hugging Face 模型权重卡核对权重协议（例如 F5-TTS 代码 MIT 但权重 CC-BY-NC；Phonon 31M Apache 但 40M CC-BY-NC） |

### 5.2 公开权威 Benchmark 与排行榜索引

没有任何一张榜单能把“像不像真人、中文错字率、实时延迟”同时测准，最靠谱的做法是**盲听榜 + 客观榜 + 延迟榜**交叉核对：

| 类别 | 平台 / 基准 | 入口链接 | 核心测什么 | 适用价值与局限 |
| :--- | :--- | :--- | :--- | :--- |
| **人类盲听 Elo** | **Artificial Analysis Speech Arena** | [Speech Arena](https://artificialanalysis.ai/arena/speech) / [TTS 总榜](https://artificialanalysis.ai/models/text-to-speech) | 盲听 A/B 投票（Elo 排行）+ 延迟 + 成本 | 行业综合参考度最高，覆盖闭源与主流开源；以英文为主 |
| **人类盲听 Elo** | **Hugging Face TTS Arena V2** | [TTS-Arena-V2](https://huggingface.co/spaces/TTS-AGI/TTS-Arena-V2) | 社区盲听 A/B 投票（Elo） | 新开源模型上架最快，支持亲自试听对比；偏重英文短句 |
| **中英零样本客观榜** | **Seed-TTS-Eval**（字节跳动开源） | [BytedanceSpeech/seed-tts-eval](https://github.com/BytedanceSpeech/seed-tts-eval) | 中文 CER / 英文 WER + WavLM 声纹相似度（SIM） | **中文与零样本克隆的行业通用标尺**，Qwen3-TTS、CosyVoice、VoxCPM2、IndexTTS2 均以此对标 |
| **多语开源汇总榜** | **Open TTS Leaderboard**（HF） | [huggingface/open-tts-leaderboard](https://github.com/huggingface/open-tts-leaderboard) | 聚合 Seed-TTS-Eval、CV3-Eval 等多语客观评测 | 主打多语种与可复现对比，适合横向筛开源模型 |
| **多语综合音质榜** | **TTSDS2** | [ttsdsbenchmark.com](https://ttsdsbenchmark.com) / [ttsds/systems](https://github.com/ttsds/systems) | 14 种语言的音频分布距离评分（FID 思路） | 比传统信号指标更贴近人耳听感 |
| **复杂文本压测集** | **EmergentTTS-Eval**（Boson AI） | [boson-ai/EmergentTTS-Eval-public](https://github.com/boson-ai/EmergentTTS-Eval-public) | 情绪、副语言、网址、数学公式、外语混排、长难句 | 专攻“Demo 听不出来的实战翻车场景”，用多模态大模型做裁判 |
| **实时延迟基准** | **Artificial Analysis / Coval** 等独立压测 | 见各平台实时语音评测报告 | **剔除开头静音后的真实 TTFA**（如超过 -45 dBFS 算开口） | 防止被厂商“首字节很快但开头塞几百毫秒静音”的口径误导 |

**看榜防坑建议**：
1. 盲听榜看听感上限，不能直接代表中文和长文稳定性；中文业务务必交叉核对 **Seed-TTS-Eval (ZH)**。
2. 开源模型的延迟强依赖目标显卡与推理引擎（原生 PyTorch vs `vLLM-Omni` / `TensorRT-LLM` / `ONNX Runtime` 差 2–5 倍）。榜单负责把候选从 20 个筛到 2–3 个，最终拍板前应拿 **20 句带数字、日期、英文缩写和专有名词的真实业务文本** 在目标机器上盲听并实测。

---

## 六、按真实业务场景直接拍板的选型矩阵

| 你的业务场景 | 首选方案 | 备选方案 | 关键取舍与避坑提醒 |
| :--- | :--- | :--- | :--- |
| **1. 手机 App / 桌面软件纯离线中英播报** | **Kokoro-82M (`v1.1-zh`) + Sherpa-ONNX** | MeloTTS / Piper（极低配） | 约 114MB ONNX 包体换远超传统引擎的自然度，Apache 2.0 无商用顾虑 |
| **2. 浏览器纯前端 / 插件无后端 TTS** | **Kokoro-82M (WebGPU/WASM)** 或 **KittenTTS Nano**（极限小包） | Phonon-31M（仅英文极速） | 优先做好 IndexedDB 模型缓存与 WebGPU→WASM 降级 |
| **3. 实时语音 AI 客服 / 电话 Agent（中文+多语+商用）** | **Qwen3-TTS (0.6B/1.7B) + vLLM-Omni** | **CosyVoice 2/3 + TensorRT-LLM** | 必须开双向流式；需要四川话/粤语等强方言直接偏向 CosyVoice 3 |
| **4. 实时英文语音助手（省钱 / 商用）** | **VibeVoice-Realtime (0.5B)** 或 **Chatterbox Turbo** | **Orpheus 3B (GGUF)**（追求极强人味） | 3–8GB 显存即可压到 200ms 内，MIT / Apache 2.0 放心商用 |
| **5. 有声书 / 播客 / 48kHz 精品配音** | **VoxCPM2**（30 语种、48kHz、Apache 2.0） | **Dia2**（英文双人播客对话） | 长文合成注意按自然段落切分并保持统一参考音频/音色向量，防止音色漂移 |
| **6. 视频译制 / 游戏 NPC（卡口型时长 + 精准情绪）** | **IndexTTS2 / 2.5** | **GPT-SoVITS v3/v4**（极小样本定制角色） | IndexTTS2 上商业项目前须核实 B 站模型协议条款；高频固定台词建议离线预渲染缓存 |
| **7. 学术研究 / 非商用极限拟人体验** | **Fish Speech S2 Pro** / **F5-TTS** | VoxCPM2 / Qwen3-TTS | 效果极具竞争力，但务必与商业生产环境做物理/法务隔离 |
| **8. 个人 MacBook 本地私有语音工具** | **MLX-Audio + Qwen3-TTS / Kokoro-82M** | LM Studio / Docker 跑 Kokoro-FastAPI | 零 API 账单、隐私全留本地，直接暴露 `/v1/audio/speech` 给各类本地 Agent 复用 |
