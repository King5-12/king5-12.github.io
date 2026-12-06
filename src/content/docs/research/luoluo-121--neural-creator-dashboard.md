---
title: "Neural Creator Dashboard 深度研究：零动画库的“光球水母”动效与本地知识图谱"
description: "luoluo-121/neural-creator-dashboard 是一款纯前端创作神经网络看板，用 AI 循环视频 + CSS 滤镜复用 + Canvas/SVG/DOM 三层混合渲染 + 手写临界阻尼弹簧，在不引入任何动画库的前提下做出了极具生命力的交互动效。"
tags: ["UI 与可视化动效", "知识图谱"]
date: "2026-12-06"
---

# Neural Creator Dashboard 深度研究

## 核心结论

`luoluo-121/neural-creator-dashboard` 是一个纯前端的个人创作看板（React 19 + Vite 7，零第三方动画库），把作品、笔记、选题和草稿渲染为“中心光球 + 5 只游动水母 + 伞状触须 + 右侧分析栏”的三层交互图谱，并附带 Obsidian/Markdown 导入脚本与通用 Agent Skill。

它最值得研究的不是复杂的后端或 AI 能力（全站无后端、无 LLM 调用），而是**极高性价比的前端动效工程**：只用 2 段 AI 生成的黑底循环视频（光球与水母），通过 CSS 色相滤镜和错峰播放变出 5 只形态各异的水母，再叠加底层 Canvas 脉冲网、中层 SVG 贝塞尔触须和 5 行手写临界阻尼弹簧，在零动画库依赖下实现丝滑流畅的生物感交互。

> **合规提醒**：仓库自 `0.2.0` 起采用 **PolyForm Noncommercial 1.0.0**（仅限学习与非商业使用，商用需另行授权；历史 `0.1.0` 曾以 MIT 发布）。学习与个人非商可直接使用；商业项目应仅借鉴其架构思路并自行重写与替换素材。

## 研究资料卡

| 项目 | 说明 |
| --- | --- |
| 仓库地址 | [luoluo-121/neural-creator-dashboard](https://github.com/luoluo-121/neural-creator-dashboard) |
| 研究版本 / Commit | `v0.2.0` · `main` 快照 `769d690fa1c06d985926d8f16772d15514b718e1`（2026-10-06） |
| 研究日期 | 2026-12-06 |
| 技术栈 | React 19、Vite 7、原生 Canvas 2D / SVG / CSS（无第三方动画或图谱库） |
| 授权协议 | PolyForm Noncommercial 1.0.0（历史 `0.1.0` MIT 例外见 `NOTICE.md`） |
| 核对范围与验证 | 源码核对 `src/neural/*`、`scripts/verify.mjs`、`NOTICE.md`；已实测运行 `node scripts/verify.mjs` 全部通过（未启动 Vite 开发服务器做浏览器渲染截图） |

---

## 1. 定位与价值

- **产品定位**（官方声明 + 源码核对）：面向内容创作者与 Obsidian/Markdown 笔记用户的本地可视化工作台。将“作品库、概念网络、方法库、选题池、创作台”五个模块组织成一张以创作者为中心、支持双向链接与数据复盘的神经图谱。
- **核心差异化**：
  - **视觉辨识度极高**：区别于常见的“暗黑卡片 + ECharts 折线图”后台模板，用有机生物隐喻（光球 = 创作核心、水母 = 模块、触须 = 具体文章、脉冲 = 双向引用）降低知识图谱的冰冷感。
  - **开箱即用的个人接入**：自带 `scripts/import-notes.mjs` 本地导入脚本与 `skills/neural-creator-dashboard/SKILL.md`，既能手动跑命令导入本地 Markdown 仓库，也能让 Claude Code / Cursor / Codex 等智能体自动完成接入。
  - **零运行时外部依赖**：不依赖数据库、不调用云端 AI，打包后为纯静态文件，选题、草稿与目标直接保存在浏览器 `localStorage`。

---

## 2. 功能与边界

| 能力维度 | 实际实现（源码核对） | 边界与限制 |
| --- | --- | --- |
| **三层舞台交互** | `Home.jsx` 管理 `hub → module → note` 三态切换：首页水母环绕光球游动 → 点击水母后光球退至左侧、水母列队、触须扇形展开文章 → 点击文章滑出右侧分析栏；支持 `Esc` 与面包屑逐层返回 | 模块固定为 5 个（`MODULES` 常量写死），新增模块需同步调整角度与滤镜配置 |
| **图谱自动推导** | `graph.js` 的 `buildGraph` 在浏览器端实时推导 6 类关系：目录归属、`[[双链]]`、选题来源、话题标签、概念提及（≥2 篇提及才生成概念节点）、双向共振（共享 ≥2 个概念） | `forceLayout` 含 O(N²) 两两斥力计算且迭代 520 轮，适合百级个人笔记；若导入数千篇笔记，首屏布局计算会明显卡顿（分析推断） |
| **问你的图谱** | `graph.js` 的 `askGraph` 基于正则关键词与图谱拓扑统计（孤立内容、双向共振、未创建断链、枢纽节点、下一步选题、作品表现），无匹配时回退到标题/正文子串打分 | **不调用任何大模型**，仅支持固定意图正则和简单字面匹配，无法做语义问答 |
| **数据导入与自检** | `scripts/import-notes.mjs` 解析 Markdown frontmatter 与正文 `[[双链]]` 输出 `src/data/my-data.js`；`scripts/verify.mjs` 校验 Skill、数据结构、动效代码特征与媒体文件 | 实测 `node scripts/verify.mjs` 全部通过（示例库解析出 4 作品、3 方法笔记、2 选题、1 草稿、4 概念）；公开部署前必须 `--reset`，否则私人笔记会被打包进静态产物 |
| **无障碍与功耗控制** | 检测 `prefers-reduced-motion` 自动关闭粒子、游动与脉冲；监听 `visibilitychange` 与暂停按钮，同步暂停视频与动画循环 | 视频素材 `orb.mp4` 约 8.3 MB、`jellyfish.mp4` 约 724 KB，弱网环境首次加载有明显带宽开销 |

---

## 3. 架构与实现（重点：动效工程拆解）

### 3.1 整体渲染与数据流

```mermaid
flowchart TB
  Data["数据源<br/>src/data/sample.js 或 my-data.js"] --> Graph["图谱引擎 (graph.js)<br/>buildGraph / forceLayout / askGraph"]
  Graph --> Stage["主舞台容器 (Home.jsx)<br/>维护 ref: live / springs (零 React 重渲染)"]

  subgraph Layers["三层混合渲染架构"]
    L1["底层: 2D Canvas (NetworkCanvas.jsx)<br/>90 颗开场粒子 + BFS 蔓延节点 + 双向脉冲"]
    L2["中层: SVG (Scene .threads)<br/>光球→水母神经丝 + 伞状贝塞尔触须 + 柔光滤镜"]
    L3["顶层: DOM + 局部 Canvas<br/>光球/水母视频转绘 Canvas + 110 颗光尘 + 卡片/分析栏"]
  end

  Stage --> L1
  Stage --> L2
  Stage --> L3
```

### 3.2 五个核心动效技巧（源码核对）

1. **单视频 + CSS 滤镜复用，低成本造出 5 只不同水母**
   - `src/neural/theme.js` 中，所有模块共用同一个 `public/media/jellyfish.mp4`。
   - 通过 `MOD_STYLE` 给每个模块分配不同的 `hue-rotate(...) saturate(...) brightness(...)` 滤镜与水平镜像 `scaleX(±1)`，并在 `onLoadedMetadata` 时按 `(index * 1.37) % 6` 错开视频初始播放时间，让 5 只水母在颜色、朝向和游动相位上完全错开。

2. **隐藏 `<video>` 逐帧转绘 `<canvas>`，规避浏览器合成坑**
   - `Home.jsx` 中的 `paintVideo()` 将 `<video>` 透明隐藏在原地负责解码播放，每帧按 `object-fit: cover` 比例裁剪并 `drawImage` 到同尺寸 `<canvas>` 上；视频尚未 `readyState >= 2` 时先绘制预加载的 `poster` 封面图。
   - 这样既避免了部分内置/嵌入式浏览器不合成 `<video>` 图层导致的黑屏问题，也确保了首屏无缝过渡。

3. **5 行手写临界阻尼弹簧，脱离 React 渲染周期**
   - `Home.jsx` 未引入 Framer Motion 或 GSAP，而是直接手写临界阻尼弹簧函数：
     ```js
     function spring(st, target, dt, k = 62) {
       const c = 2 * Math.sqrt(k);
       st.v += (-k * (st.x - target) - c * st.v) * dt;
       st.x += st.v * dt;
       return st.x;
     }
     ```
   - 所有动态坐标、缩放、透明度和弹簧状态都存放在 `live.current`（React `useRef`）中，由单一 `requestAnimationFrame` 循环每帧直接写入 DOM 的 `style.transform`、`style.opacity` 以及 SVG path 的 `d` 属性，完全不触发 React 重渲染。
   - 细节防护：对 `dt` 做 `Math.max(0, Math.min(1 / 30, ...))` 限幅，防止切标签页回来后时间跳变或负 `dt` 引发 `NaN`；每帧先注册下一帧 `requestAnimationFrame` 再 `try/catch` 执行绘制，单帧异常不会让动画停摆。

4. **底层 Canvas 的 BFS 蔓延与双向脉冲**
   - `NetworkCanvas.jsx` 在初始化时以 `core` 为起点做一次 BFS 计算每个节点的图谱深度 `d`，开场动画按 `d` 和随机种子依次将节点从光球位置向外弹出（缓出立方曲线）。
   - 单向边只沿出链方向发射一颗脉冲光点；双向边（`both === true`）画成微弯的二次贝塞尔曲线，并在 `lane = 0 / 1` 两条轨道上同时相向发射香槟金与玫瑰粉脉冲，配合 `globalCompositeOperation = 'lighter'` 叠加出荧光感。

5. **伞状触须的错峰展开与防跳动布局**
   - 点击水母进入 `module` 态时，`slotOf()` 会把被选中的水母排到纵列正中间（第 2 格），触须从中间向上下对称展开。
   - 每条文章触须按 `160 + i * Math.min(90, 1800 / items.length)` 毫秒依次激活弹簧目标，形成“逐根长出”的开花节奏。
   - 布局计算提前预留了右侧分析栏的宽度（`panelLeft`），因此从 `module` 态点击文章进入 `note` 态滑出右侧栏时，左侧的伞状列表位置完全不变、不会跳动。

---

## 4. 选型与落地

### 适用场景
- **个人创作者 / Obsidian 重度用户**：希望把本地 Markdown 知识库变成极具视觉冲击力的个人展示页或复盘看板（数据量在数百篇以内体验最佳）。
- **前端动效学习与参考**：想研究如何在不引入重型 3D/物理引擎（如 Three.js、Matter.js）的情况下，用 2D Canvas + SVG + AI 循环视频做出“有生命力”的页面。

### 授权与合规边界
- **个人学习 / 非商业个人主页**：符合 PolyForm Noncommercial 1.0.0 许可，可直接基于当前仓库定制。
- **商业产品 / 企业内部商用看板**：当前 `0.2.0` 协议**禁止商业使用**。虽然 `NOTICE.md` 明确说明历史 `0.1.0`（commit `20d06c9`）仍保有 MIT 授权，但直接复用仍需仔细剥离后续改动与 AI 视频素材。最稳妥的落地方式是：**只借鉴其“循环视频滤镜复用 + 三层混合渲染 + 手写临界阻尼弹簧”的工程模式**，在自有项目中独立重写代码并自制素材。

### 可直接复用的工程模式
1. **视频素材轻量化**：若要在生产环境借鉴此方案，建议将 `orb.mp4`（8.3 MB）转码压缩为更小的 WebM/HEVC 或降低分辨率，并配合封面图渐进加载。
2. **大规模节点优化**：若自有业务节点超过 500 个，建议将 `graph.js` 中的 O(N²) 斥力循环替换为四叉树（Barnes-Hut，如 `d3-force`）或移入 Web Worker 异步计算，避免阻塞主线程。
