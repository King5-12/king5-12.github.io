---
title: "NVIDIA LocateAnything 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "LocateAnything-3B 是一个“看图找位置”的视觉模型：你给它一张图和一句自然语言描述，它直接返回画面里的精确坐标。比如在电脑截图里找“右上角的搜索按钮”、在扫描文档里圈出指定条款，或在照片里一次标出所有水瓶。传统视觉大模型像念快递单号一样逐个数字往外蹦，目标一多就会变慢；它最值得借鉴的"
tags: ["research"]
---

# NVIDIA LocateAnything 研究报告

## 结论摘要

LocateAnything-3B 是一个“看图找位置”的视觉模型：你给它一张图和一句自然语言描述，它直接返回画面里的精确坐标。比如在电脑截图里找“右上角的搜索按钮”、在扫描文档里圈出指定条款，或在照片里一次标出所有水瓶。传统视觉大模型像念快递单号一样逐个数字往外蹦，目标一多就会变慢；它最值得借鉴的是 **Parallel Box Decoding（PBD）**——按一个框的几何结构训练和解码，让四个坐标在同一轮里一起生成，多个框再沿序列依次推进。当 Hybrid 模式发现某个框拿不准时，只对这个可疑框的剩余部分临时切回逐 token 慢写，兼顾速度与准度。

NVIDIA 在单张 H100、COCO 评测下报告 Hybrid 达到 **12.7 框/秒**，约为 Rex-Omni-3B 的 2.5 倍。需要注意的是，这个数字只衡量框解码吞吐；实际落到业务里的 GUI 单次定位延迟、完整 Agent 任务成功率和目标硬件成本仍需实测。此外，公开权重受 NVIDIA 非商业研究或评估条款限制，商用上线需另行核实许可。[论文 v1](https://arxiv.org/html/2605.27365v1) · [权重许可证](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/LICENSE)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 对象 | NVIDIA Eagle Embodied 下的 LocateAnything，面向视觉定位研究、离线标注和感知模块评估 |
| 项目标识 | `NVlabs--Eagle` |
| 首次发布 | 2026-05-26，见 [论文 v1](https://arxiv.org/abs/2605.27365v1) 和 [模型卡](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/README.md) |
| GitHub 源码 | `06edcff802dbdd167d196c7a1c5b44929e07d951`，main，提交日期 2026-11-07。[Embodied 快照](https://github.com/NVlabs/Eagle/tree/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied) |
| Hugging Face | [公开模型和推理代码](https://huggingface.co/nvidia/LocateAnything-3B/tree/c32291ca5e996f5a7a485845b4f57a233936bba0)。6 月 12 日的 `c32291ca5e996f5a7a485845b4f57a233936bba0` 含 LA Flash 文档。标准解码文件追溯到初始发布 `d979fab86ffd8733c3834005e6daf3a7b4f59331` |
| 研究日期与深度 | 2026-11-10，标准研究。核对公开 3B、GitHub Worker、标准 PBD 推理、训练入口和批处理接口。VFlash 另属 Eagle Embodied 的方法，本报告范围为 LocateAnything |
| 许可 | [Eagle 仓库代码 Apache-2.0](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/LICENSE)。[公开模型许可证](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/LICENSE) §3.3 将权重及其衍生物限制在非商业研究或评估。模型卡另列 Qwen Research License 和 MoonViT MIT。数据沿用各上游条款 |

## 2. 主要问题与项目价值

| 需求 | 常见做法 | LocateAnything 的价值 |
| --- | --- | --- |
| 在开放类别里找多个实例 | 专用开放词表检测器，或让通用 VLM 逐 token 输出坐标 | 自然语言可以表达对象、属性和关系。输出多个框时，PBD 减少逐坐标等待 |
| 按意图找高分辨率截图中的控件 | DOM、无障碍树或截图定位 | 视觉定位可以覆盖无结构化入口的截图。交给动作层的是框或点 |
| 找到文档里的指定区域 | 版面检测加 OCR，并由应用层匹配关键词 | 允许直接用描述找版面元素或文本区域。结构化抽取仍由下游完成 |

## 3. 核心能力与边界

| 能力 | 已核对行为 | 边界 |
| --- | --- | --- |
| 开放词表和密集检测 | 原生 `detect` 将类别列表用 `</c>` 拼进任务提示。布局检测复用同一入口 | 召回取决于图像、描述和训练分布。建议单独评估无目标场景的误检 |
| 指代表达定位 | 原生 `ground_single` / `ground_multi` 明确区分单实例和多实例 | 输出为生成文本。调用端需要处理缺框、重复框、截断和类别归属 |
| GUI、指点与文字区域 | 原生 `ground_gui`、`point`、`ground_text`、`detect_text`，支持框或点 | Worker 不提供点击执行、界面状态验证、表格结构恢复或 PDF 阅读顺序 |
| 以图找图 | Worker 有参考图 / 框裁剪入口，GitHub 提供视觉提示微调脚本 | 官方明确公开 3B 权重开箱不具备视觉提示推理能力。API 参数的存在只证明接线 |
| 批量推理 | Hugging Face 提供 `batch_utils` 与 `kernel_utils`，GitHub Worker 可接入 | Worker 的批量后端只接受 Hybrid。标准单图路径提供 Fast / Slow / Hybrid |

源码和官方范围见 [Worker 任务 API](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L414-L527) · [视觉提示、批推理和训练说明](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/document/lam/README.md) · [批处理运行时](https://huggingface.co/nvidia/LocateAnything-3B/tree/c32291ca5e996f5a7a485845b4f57a233936bba0/batch_utils)

## 4. 总体架构

[查看推理架构与回退流程图](assets/architecture.html)

```mermaid
flowchart LR
    I["图片 + 自然语言"] --> W["Worker / Processor"]
    subgraph M["LocateAnything-3B"]
      V["MoonViT + MLP"] --> Q["Qwen2.5 解码器 + KV 缓存"]
      Q --> P["PBD 采样与格式判断"]
      P -->|"Hybrid 可疑框续写"| Q
    end
    W -->|"图像 patch / 网格"| V
    W -->|"文本 token"| Q
    P -->|"结构化 token 文本"| R["Worker 解析为像素框 / 点"]
```

| 组件 | 职责与状态 | 固定源码 |
| --- | --- | --- |
| Worker / Processor | Worker 复用模型和处理器。每次调用构造任务提示和消息，生成图像 patch、网格尺寸及文本 token | [Worker 标准路径](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L148-L240) · [Processor](https://huggingface.co/nvidia/LocateAnything-3B/blob/d979fab86ffd8733c3834005e6daf3a7b4f59331/processing_locateanything.py) |
| MoonViT + MLP | 视觉编码器按网格提取特征，MLP 投影到语言模型空间。生成首轮把视觉特征交给语言模型 | [公开模型实现](https://huggingface.co/nvidia/LocateAnything-3B/blob/d979fab86ffd8733c3834005e6daf3a7b4f59331/modeling_locateanything.py) |
| Qwen2.5 + PBD | 自定义生成循环维护请求内的 token 前缀、KV 缓存和当前模式。并行轮加入 mask 位置，采样后裁掉临时位置缓存，再沿已接受前缀推进 | [GitHub 推理镜像](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/eaglevl/utils/lam/modeling_locateanything.py#L307-L539) · [论文 §3 与附录 A.2](https://arxiv.org/html/2605.27365v1) |
| 解析及消费者 | 标准 Worker 返回 `answer`，可带 history 与 stats。静态解析器将 0–1000 坐标按原图宽高还原。应用决定裁剪、叠框或点击 | [Worker 解析](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L495-L527) |

标准部署形态是进程内 Python Worker。批量后端依赖独立的 HF 运行时文件和相应 GPU attention 后端。请求前缀和 KV 缓存随推理结束释放，所核对的 Worker 路径无需业务数据库。 [批量初始化](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L61-L97)

## 5. 核心流程与关键概念

[查看核心执行流程图](assets/core-flow.html)。图以查找截图中的搜索按钮为例，展示任务提示与张量预处理、MTP 六位块并行预测、Hybrid 异常框局部回退至 NTP 逐 token 续写，以及最终还原像素坐标的完整执行路径。

```mermaid
flowchart TD
    A["收到截图与自然语言描述<br/>ground_gui(..., mode=hybrid)"] --> B["AutoProcessor 与 MoonViT+MLP 编码"]
    B --> C["MTP 同轮并行预测 6 位块"]
    C --> D{"Hybrid 候选质量判定<br/>decode_bbox_avg"}
    D -->|"格式有效"| E["接受整块并推进前缀"]
    E -->|"下一目标"| C
    E --> F["parse_points / parse_boxes<br/>还原原图像素坐标"]
    D -->|"异常框 error_box"| G["handle_pattern 保留有效前缀<br/>切换 NTP 逐 token 续写"]
    G -->|"遇框尾切回 MTP"| C
```

以查找截图中的搜索按钮为例。

1. `ground_gui(image, phrase, output_type="point")` 构造指点提示，调用 `predict`。默认 Hybrid，标准路径通过 `AutoProcessor` 构造张量，调用 checkpoint 注册的自定义 `generate`。 [入口](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L481-L487) · [标准分派](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L242-L310)
2. 标准解码将一个框表示为 6 个位置，即起始标记、四个坐标和结束标记。点和空目标可用更短的有效序列，其余位置用空标记填充。训练联合学习逐 token 和块预测，块内双向注意、块间保持因果顺序。 [论文 §3](https://arxiv.org/html/2605.27365v1) · [训练样本块构造](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/eaglevl/train/lam_finetune_magi_stream.py#L385-L450)
3. Hybrid 先预测整块。公开标准推理中的 `decode_bbox_avg` 对候选框的坐标位置检查前 5 个候选。当首个有效坐标概率低于 0.9、有效候选至少两个且 token ID 跨度大于 60，就用无效 token ID 标记该位置。论文 §3.3 描述的是 0.7 / 80。格式异常进入 `error_box` 时，`handle_pattern` 保留框头和连续有效坐标前缀，生成循环改用逐 token 续写，遇框尾再切回 MTP。续写若遇到坐标、空目标或框尾以外的 token，可提前结束整次生成。 [公开采样实现](https://huggingface.co/nvidia/LocateAnything-3B/blob/d979fab86ffd8733c3834005e6daf3a7b4f59331/generate_utils.py) · [生成循环](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/eaglevl/utils/lam/modeling_locateanything.py#L415-L512)
4. Worker 返回原始答案。调用者用 `parse_points` 或 `parse_boxes` 按原图尺寸换算。解析器匹配数字标记，未匹配的格式或空目标会被跳过。它没有检查数值范围、框角顺序，也未返回类别或校准置信度。空解析结果应和合法无目标输出区分。 [解析实现](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/locateanything_worker.py#L495-L527)

## 6. 关键设计与取舍

**块对齐减少串行轮次。** 四个坐标同属一个对象，训练目标对齐几何边界可避免任意 token 分块跨过对象或类别。数据按空间顺序组织多框输出。代价是需要定制 tokenizer、注意力掩码、训练样本和生成循环。论文在另一个 Qwen3-VL-4B 骨干上做了 COCO 受控实验，NTP 到 PBD Hybrid 从 2.8 提升到 9.4 BPS，F1 从 50.8 到 52.0。该实验比跨模型速度比较更能说明设计本身的贡献。 [论文 §3、表 6、表 13](https://arxiv.org/html/2605.27365v1)

**回退是启发式判定。** 它能修复部分不规则或含糊的块，仍可能接受格式正确的错框。切换频率受目标密度、任务和采样配置影响。以下取论文附录表 12 的同表数据，展示不同任务中速度与效果的差异。吞吐列来自 COCO 单 H100 口径，COCO/LVIS 输入短边缩放到 840 像素。 [论文表 12 与附录 C.5](https://arxiv.org/html/2605.27365v1) · [官方硬件说明](https://research.nvidia.com/labs/lpr/locate-anything/)

| 作者报告指标 | Fast | Hybrid | Slow |
| --- | ---: | ---: | ---: |
| COCO 框吞吐（框/秒） | 15.3 | 12.7 | 4.3 |
| COCO F1 | 52.2 | 54.7 | 55.1 |
| Dense200 F1 | 46.8 | 61.3 | 61.5 |
| ScreenSpot-Pro Acc | 59.7 | 60.3 | 60.5 |
| SROIE F1 | 38.8 | 39.3 | 64.4 |

论文正文的主表和附录模式表对部分数据集给出的数值不同，例如 Dense200 Hybrid 分别为 58.7 和 61.3，版本文本未明确解释差异。ScreenSpot-Pro 的 60.3 按附录标签记为准确率。正文叙述称其为 mean F1。公开评估代码按任一预测点或框中心落入标注框计命中，并聚合为准确率。跨模型主表的 12.7 对 5.0 和 1.1 框/秒分别约为 2.5 倍和 11.5 倍。应用层延迟还要计入图像预处理、视觉编码、首轮 prefill、输出解析和排队。 [论文表 1–3、表 12](https://arxiv.org/html/2605.27365v1) · [ScreenSpot-Pro 评估实现](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/evaluation/metrics/sspro_metric.py#L249-L383)

**数据和解码共同影响结果。** 官方概述约 1200 万图像、1.38 亿以上查询、7.85 亿框。论文附录 B.4 另报告超过 1.39 亿查询和 2200 万负样本。公开数据以 JSONL 标注、映射和可发布的媒体池组织，部分媒体需另行获取。论文总量和公开可获得媒体量应分别记录。 [论文附录 B](https://arxiv.org/html/2605.27365v1) · [数据卡](https://huggingface.co/datasets/NVEagle/LocateAnything-Data)

## 7. 适用与不适用场景

| 场景 | 判断 | 采用条件 |
| --- | --- | --- |
| 开放类别离线预标注、密集场景研究 | 优先评估 Hybrid | 重点测漏检、无目标误检、高 IoU F1 和每张图的有效框数。按类别、尺寸和密度分桶 |
| GUI Agent 视觉回退 | 适合研究性评估 | 用真实桌面分辨率与缩放比例评估有效点击命中、误点、无目标拒绝和 p95 延迟。动作层负责状态与结果校验 |
| 文档区域定位和裁剪 | 适合补充现有解析流水线 | 文档集要覆盖扫描件、小字、密集文字和表格。文字转写、表格结构和阅读顺序单独验收 |
| 用公开权重直接承接商用业务 | 许可受限 | 按模型许可证与上游条款核实相应使用权 |
| 固定类别、严格实时约束或安全关键动作 | 证据不足 | 需要目标硬件上的延迟上界、可校准阈值、失效处理和专门验收。论文的 BPS 无法推出这些指标 |

## 8. 优点、局限与成熟度

- 公开材料覆盖代码、权重、训练、评测和数据接入。GitHub 本次快照包含训练脚本、LoRA 与评测入口。发布仓 6 月补充批量推理，11 月的 Eagle 快照更新文档与许可头。生产服务的 SLA 和稳定性未纳入验证。 [GitHub 快照](https://github.com/NVlabs/Eagle/tree/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied) · [模型历史](https://huggingface.co/nvidia/LocateAnything-3B/commits/main)
- 公开权重两份 safetensors 合计约 7.66 GB，这是文件体积。图像 token、激活和 KV 缓存会增加运行显存。官方 4K A100、batch 4 个案中，LA Flash 相对 dense SDPA 把峰值保留显存从 35.12 GB 降到 11.71 GB，耗时从 8.2600 秒到 8.0314 秒。该例主要体现显存收益。 [模型文件](https://huggingface.co/nvidia/LocateAnything-3B/tree/c32291ca5e996f5a7a485845b4f57a233936bba0) · [LA Flash 官方说明](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/document/lam/README.md)
- 自定义 `generate` 和 attention 路径是部署兼容性的关键。MLX-VLM 已实现 LocateAnything 的三种解码模式，见下节。vLLM、SGLang 和其他第三方量化在目标版本能否保留相同的 PBD 行为，本次未确认。 [模型卡](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/README.md) · [公开生成源码](https://huggingface.co/nvidia/LocateAnything-3B/blob/d979fab86ffd8733c3834005e6daf3a7b4f59331/modeling_locateanything.py)

## 9. 上手路径与验证情况

### NVIDIA 显存预算与 Apple Silicon

NVIDIA 官方资料给出了硬件样例和模型文件体积，未公布通用最低显存。原版两份 safetensors 约 7.7 GB。以下是单张 NVIDIA GPU、原版权重全驻留、单图 `batch=1` 的预算估算，实际用量还取决于分辨率、输出长度、attention 后端和进程占用。 [模型文件](https://huggingface.co/nvidia/LocateAnything-3B/tree/c32291ca5e996f5a7a485845b4f57a233936bba0) · [官方推理说明](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/README.md)

| NVIDIA 显存 | 单图推理判断 |
| --- | --- |
| 8 GB | 仅权重就占去大部分显存，原版全驻留余量很小。可另行验证量化或 CPU 卸载及其解码兼容性 |
| 12 GB | 原版单图、小到中等分辨率的尝试起点 |
| 16 GB | 原版单图更稳妥的起点。4K、长输出和批量场景需按实际负载测量 |

官方 A100 上的 4K、`batch=4` 个案，LA Flash 与 dense SDPA 的峰值保留显存分别为 11.71 GB 和 35.12 GB。该结果对应特定后端和输入，不能直接用作 12 GB 消费卡的最低配置证明。 [官方 4K 测试](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/document/lam/README.md)

**Apple Silicon 路径。** 官方 Worker 默认使用 CUDA。MLX-VLM 已合入 Apple Silicon 的 LocateAnything 实现，提供逐 token 解码和通过 `model.pbd_generate` 显式选择 `fast` 或 `hybrid` 的并行解码路径。社区 `mlx-community/LocateAnything-3B-4bit` 实为混合 4/8-bit 量化，模型仓约 3.1 GB。该数字是下载体积。 [MLX-VLM 合入记录](https://github.com/Blaizzy/mlx-vlm/pull/1242) · [模式调用说明](https://github.com/Blaizzy/mlx-vlm/blob/main/mlx_vlm/models/locateanything/README.md) · [量化说明](https://huggingface.co/mlx-community/LocateAnything-3B-4bit/blob/main/README.md) · [模型文件](https://huggingface.co/mlx-community/LocateAnything-3B-4bit/tree/main)

**本机适配判断。** 2026-11-10 只读核对的 MacBook Pro 为 M3 Max、30 核 GPU、36 GB 统一内存、macOS 14.6。单张图像或截图适合先试 MLX 量化版。macOS 14 arm64 有对应的 MLX Metal 安装包。此次仅核对硬件和软件支持，未安装依赖、加载权重或执行推理，实际峰值内存、延迟和量化定位精度待测。 [MLX 安装要求](https://ml-explore.github.io/mlx/build/html/install.html) · [MLX Metal 安装包](https://pypi.org/project/mlx-metal/)

### CUDA 上手路径

官方标准路径使用 CUDA 版 PyTorch，在固定 Eagle 快照的 `Embodied` 目录按官方依赖安装，并将固定 HF revision 的模型下载到本地。审阅 checkpoint 自定义 Python 后，用本地模型目录初始化 Worker。下面是调用方式，研究中未执行 GPU 推理。 [安装与快速开始](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/document/lam/README.md) · [依赖声明](https://github.com/NVlabs/Eagle/blob/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied/pyproject.toml)

```python
from PIL import Image
from locateanything_worker import LocateAnythingWorker

image = Image.open("screen.png").convert("RGB")
worker = LocateAnythingWorker("/path/to/pinned/LocateAnything-3B")
result = worker.ground_gui(
    image, "the search button", output_type="point", generation_mode="hybrid"
)
points = worker.parse_points(result["answer"], *image.size)
```

| 验证 | 结果与范围 |
| --- | --- |
| 源码快照 | 获取 Eagle 独立稀疏仓库，核对 Worker、预处理、模型生成循环、采样、解析及训练块构造。HF 模型文件用官方版本页静态核对 |
| 端到端路径 | 静态追踪 GUI 定位从任务 API 到像素坐标。未加载权重、执行 GPU 推理或复跑论文基准 |
| 推理遥测 | 标准实现可打印生成 token 数、前向步数、prefill、总生成耗时和回退次数。此次没有模型调用。未采集实测耗时或模型 token，输入 token 与跨请求统计也未验证 |
| 图表 | 使用仓库现有默认样式。HTML 自检和节点、连线及源码关系复核，见本报告的图和组件表 |

## 10. 研究结论与可借鉴点

优先把它视为开放词表视觉定位的研究候选，尤其适合同时覆盖物体、截图控件和文档区域的工作。若主要负载是大量框，先测 Hybrid。若任务更像高密度文字识别或精细标注，把 Slow 纳入同机对照。选型前，用实际输入补齐有效结果吞吐、无目标误检、p95 端到端延迟、峰值显存及回退比例。

最可迁移的设计是 **让解码块与领域对象对齐，并对可疑部分局部回退**。论文在另一骨干上的受控实验支持继续研究这一方法。模型服务接入时，像素坐标、对象身份、空结果和无效结果应成为单独可验证的契约。

## 参考资料

[官方项目页](https://research.nvidia.com/labs/lpr/locate-anything/) · [论文 v1](https://arxiv.org/html/2605.27365v1) · [GitHub 项目快照](https://github.com/NVlabs/Eagle/tree/06edcff802dbdd167d196c7a1c5b44929e07d951/Embodied) · [模型卡](https://huggingface.co/nvidia/LocateAnything-3B/blob/c32291ca5e996f5a7a485845b4f57a233936bba0/README.md) · [数据卡](https://huggingface.co/datasets/NVEagle/LocateAnything-Data) · [官方演示](https://huggingface.co/spaces/nvidia/LocateAnything)
