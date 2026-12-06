---
title: "Anatomy 深度研究：把技术概念造作可交互等轴测机械的 Agent Skill 工程范式"
description: "wheresryan22/anatomy（30.4k Stars，MIT）是一个零依赖的 Agent Skill 与等轴测图形引擎套件，用“物理机械隐喻 + SVG/WebGL/3D 混合渲染 + 几何射线审计 + 无头 Chrome 视觉闭环”让 AI 稳定产出工业级交互图解。"
tags: ["UI 与可视化动效", "Agent Skill"]
date: "2026-12-06"
---

# Anatomy 深度研究

## 核心结论

`wheresryan22/anatomy` 是面向 Claude Code / Codex / OpenCode / Antigravity / MiniMax Code 的开源 Agent Skill（MIT 协议，零第三方 npm 依赖）。它的核心理念是**“物体即解释”（The object is the explanation）**——不画传统的方框箭头流程图，而是让 Agent 把技术概念发明成一台真实运转的物理机械（如用弹子锁解释缓存键、用龙门绘图仪解释共享 GPU 上下文、用猛禽火箭发动机演示管路与流体），再以等轴测 SVG + 可选 WebGL 着色器 + 实验性 3D 模式交付为独立 HTML、静态 SVG、React 组件甚至 A4/Letter 矢量 PDF。

它之所以能拿到 30k+ Stars，不在于“写了一段很长的画图提示词”，而在于**把 AI 绘图最容易翻车的几何、遮挡、着色、穿模和视觉验收全部工程化了**：仓库内置了超过 600KB 的纯 Node/ESM 几何与渲染套件（`kit/`）、一套基于射线检测的自动穿模与画家顺序审计器（`kit/audit.mjs`），以及基于无头 Chrome 的 4× 局部放大截图与断线检查脚本（`scripts/`）。

## 研究资料卡

| 项目 | 说明 |
| --- | --- |
| 仓库地址 | [wheresryan22/anatomy](https://github.com/wheresryan22/anatomy) |
| 研究版本 / Commit | `v1.1.0+` · `main` 快照 `1482e8469b0a9e0d8cc18ea2740a01423d29ae80`（2026-10-18，含 PR #126 Printable sheets） |
| 研究日期 | 2026-12-06 |
| 技术栈 | 纯 Node.js（≥ 20.10）ESM / TypeScript、原生 SVG、WebGL GLSL、React 组件适配、无头 Chrome（验证用） |
| 依赖与协议 | **0 第三方依赖**；MIT License |
| 核对范围与验证 | 源码核对 `README.md`、`SKILL.md`、`kit/iso-kit.mjs`、`kit/` 与 `scripts/` 目录结构；已实测运行 `scripts/audit-projection.test.mjs`（6/6 纯 Node 几何审计单测通过）；`scripts/lines.test.mjs` 因沙箱环境无头 Chrome 超时未完成 |

---

## 1. 定位与价值

- **解决什么痛点**（官方声明 + 源码核对）：让大模型直接手写 SVG 画复杂技术图，几乎必然出现视角不统一、线条悬空、前后遮挡错乱、管路穿模、文字溢出以及“一眼 AI 塑料感”的问题。
- **核心解法**：
  1. **设计方法论固化（`SKILL.md` + `references/craft.md`）**：强制先做规模分级（Figure / Hero / Epic）、建立真实数值模型、列出 ≥40 个真实机械零件，再动笔写几何。
  2. **确定性几何与渲染引擎（`kit/`）**：不让 AI 手算 SVG 坐标，而是调用统一等轴测相机（默认方位角 45°、仰角 30°）和实体原语（`slabOf`、`extrude`、`lathe`、`tubePieces`）自动生成四阶明暗着色与轮廓。
  3. **机器可证明的质量门禁（`kit/audit.mjs` + `scripts/`）**：用程序证明“静止、拆解和动画每一帧都没有管路穿模、没有悬空线头、遮挡顺序完全正确”，而不是靠肉眼盲猜。

---

## 2. 功能与边界

| 能力维度 | 实际实现（源码核对） | 边界与限制 |
| --- | --- | --- |
| **核心 SVG 实体图** | `kit/iso-kit.mjs` / `.ts` 提供统一等轴测投影、实体挤出四阶着色、圆角平面、刻度尺、滚花旋钮、弹簧线圈等；支持输出独立 HTML、内嵌样式的单 `.svg`、React/Next.js 服务端+客户端分离组件 | 高度依赖 Agent 遵循工作流与多轮迭代；单张 Hero/Epic 图生成耗时较长（官方估算 Hero 约 2–4 小时，Epic ≥6 小时）且 token 消耗显著 |
| **SVG + WebGL 夹心层** | `kit/gl.mjs` 在底层 SVG 与顶层 SVG 之间插入透明 WebGL Canvas，共享同一套等轴测相机（`GLSL_ISO`、`rayOf`、`pixelOf`），用于火焰、尾焰、水面焦散、灯光和蒸汽；支持明暗双主题与无 WebGL 降级 | 亮色主题 Shader 需要按“纸面墨水模型”编写（禁止 `screen` 混合），开发与调试复杂度高 |
| **实验性 3D 转动模式（Beta）** | `kit/turn.mjs`（140 KB）、`kit/turn-fixed.mjs`（147 KB）、`kit/turn-build.mjs`、`kit/turn-audit.mjs` 支持局部零件真 3D 旋转、铰链弯曲与自由脱落，每帧按套件规则重投影与重着色 | 仍处 Beta 阶段：小图可跑 60 fps，官方实测 380 零件复杂手部模型在 1440p 下约 20 fps、移动端节流下约 13–15 fps；完整 `turn-check.mjs` 验证 30 个零件需 15–20 分钟 |
| **自动几何审计与视觉验证** | `kit/audit.mjs`（92 KB）通过射线检测校验净空、终端落点、折弯捏扁、自交、曲率抖动与画家顺序；`scripts/capture.mjs` / `drive.mjs` / `lines.mjs` 驱动无头 Chrome 做截图、慢放接触表、断线检测 | 完整视觉门禁强依赖本机可用的 Chrome/Chromium；在无浏览器或受限沙箱环境下只能跑纯 Node 的几何审计单测 |
| **PDF 导出与社区发布** | `scripts/print.mjs` / `print-sheet.mjs` 将交互图的指定姿态冻结为矢量静帧，排版为 A4/Letter PDF；`scripts/publish.mjs` 支持一键提 PR 发布到社区画廊 | 社区发布仅提交源码，由画廊在锁定沙箱中重建与截图 |

---

## 3. 架构与实现

### 3.1 Agent 协作与构建验证闭环

```mermaid
flowchart LR
  Req["用户需求<br/>/anatomy 解释某技术概念"] --> Size["1. 规模定级与建模<br/>Figure / Hero / Epic + 真实数值模型"]
  Size --> Parts["2. 机械隐喻与零件清单<br/>≥40 实体零件 + 装配关系"]
  Parts --> Kit["3. 确定性几何构建 (kit/)<br/>iso-kit / lathe / tube / gl / turn"]
  Kit --> Audit["4. 静态几何审计 (audit.mjs)<br/>射线求深 + 穿模/净空/终端检查"]
  Audit -- "不通过: 修几何(禁止硬调 z-index)" --> Kit
  Audit -- "audit passed" --> Chrome["5. 无头 Chrome 视觉门禁 (scripts/)<br/>lines.mjs 断线归零 + 4× 局部放大 + drive.mjs 慢放"]
  Chrome -- "发现悬空线/穿帮/闪烁" --> Kit
  Chrome -- "全部通过" --> Out["6. 多形态交付<br/>独立 HTML / SVG / React / A4 PDF"]
```

### 3.2 关键技术实现拆解（源码核对）

1. **统一等轴测相机与实体四阶着色（`kit/iso-kit.mjs`）**
   - 默认相机参数固定为 `AZIMUTH = 45°`、`ELEVATION = 30°`、`SHADES = 4`，`iso([x, y, z], projection)` 与 `depthOf([x, y, z], projection)` 保证所有静态零件、回转体、管路和 WebGL 着色器处于完全一致的世界坐标系。
   - 强制“实体优先于线框”：每个零件都填充纸面底色并按由后到前、由下到上的画家顺序绘制，用明暗层级（`lo` 底座、`mid` 结构、`hi` 主体、`lit` 唯一高亮焦点）建立工业图纸般的秩序感。

2. **复杂曲面与管路的分段可排序机制（`kit/lathe.mjs` & `kit/tube.mjs`）**
   - `lathe.mjs`（48 KB）负责沿任意轴生成回转体（喷管、法兰、阀门、球体、马鞍垫），支持平滑节点自动切换平滑着色，避免曲面上出现色阶断层（tone staircase），并可用 `bandsOf` 将长曲面切分为可深度排序的环带。
   - `tube.mjs`（14 KB）将 3D 管路与线缆切分为可独立排序的短段（`tubePieces`），在穿过卡箍/法兰处自动留出 `gaps`，并支持沿截面生成编织纹或波纹，避免简单虚线穿帮。

3. **射线求深与零容忍几何审计（`kit/audit.mjs`）**
   - 当图面包含大量管路与回转体时，人工调绘制顺序几乎不可能不出错。`audit.mjs`（92 KB）让构图代码在绘制同时向 `recorder` 注册每个零件的真实三维形状；`settle()` 对屏幕上有重叠的每一对图元做射线求深，自动解算画家顺序键。
   - `auditOrExit()` 在构建结束时运行 12 项硬门禁（净空、实体碰撞、终端落点、悬空端、支撑、折弯捏扁、自重叠、拥挤度、替身形状作弊检测、曲率抖动、落座、深度序），任意一项非零即退出失败。实测其 `audit-projection.test.mjs` 中的 6 项投影与深度求交单测均在 5ms 内通过。

4. **“夹心式” WebGL 与纸面亮色着色器（`kit/gl.mjs`）**
   - 为了让火焰、水流、焦散“真正活在图纸内部”而不是糊在最上面，Anatomy 把图形拆成 **底层 SVG + 中间 WebGL Canvas + 顶层 SVG** 三层，并在 GLSL 中注入与 JS 侧完全一致的等轴测相机函数。
   - 亮色主题下禁止使用暗色主题的 `mix-blend-mode: screen` 叠加，而是按“纸面墨水”公式求解预乘 Alpha，确保所有光效在边界处平滑归零、不硬切、不闪烁。

---

## 4. 选型与落地

### 适用场景
- **高规格技术文档、工程博客与产品官网**：需要用“让人一眼记住的交互机械”解释复杂系统原理（如分布式协议、渲染管线、缓存机制、硬件结构），追求 Linear / Stripe 级别的视觉质感。
- **Agent Skill 工程化参考样本**：如果你正在设计自己的视觉/前端生成类 Agent Skill，Anatomy 是目前开源社区中**“把提示词约束下沉为确定性 SDK + 自动审计 + 浏览器视觉验收闭环”**的顶级范本。

### 不适用场景
- **日常快速架构图 / 需求评审草图**：生成一张精致的 Anatomy 图需要多轮迭代与较高 token 成本，日常沟通仍应优先使用 Mermaid、D2 或 Excalidraw。
- **高频实时数据监控大盘**：它面向“概念与原理演示”，而非海量业务指标的实时图表看板。

### 落地建议
1. **直接安装体验**：MIT 协议非常友好，可通过 `npx skills add wheresryan22/anatomy -g` 安装到 Claude Code / Codex / OpenCode 等客户端，先从 `Figure` 级别（40–80 零件）试水。
2. **复用其工程模式**：即使不画等轴测机械，也可以直接借鉴它的三板斧——**零依赖确定性绘图工具包 + 构图期几何自检 + 无头浏览器自动截图/断线验收**，大幅提升 AI 生成复杂前端图形的稳定度。
