---
title: "Orca 研究报告"
pubDatetime: 2026-12-04T13:13:08+08:00
description: "Orca（stablyai/orca）是一款采用 MIT 许可证、社区体量极大（2026-12-04 约 154.7k Stars / 9.9k Forks / PR #56518+）的开源多 AI Coding Agent 桌面 IDE 与跨端编排运行时。它以“Bring Your Own Eve"
tags: ["research"]
---

# Orca 研究报告

## 结论摘要

**Orca**（`stablyai/orca`）是一款采用 **MIT 许可证**、社区体量极大（2026-12-04 约 **154.7k Stars / 9.9k Forks / PR #56518+**）的开源多 AI Coding Agent 桌面 IDE 与跨端编排运行时。它以“**Bring Your Own Everything**”为核心主张，原生支持用户用自己的订阅并行运行 **45+ 种 CLI Coding Agent**（Claude Code、Codex、Grok、OpenCode、Cursor、Pi 等），覆盖本地 Git Worktree / Folder Workspace、SSH、Windows WSL、云端 Ephemeral VM、无头服务端 `orcad` 以及 iOS/Android 移动端。架构上，Orca 并非普通单体 Electron 壳，而是通过 **独立 PTY 守护进程（含 Rust `orca-terminal-host`）+ 30+ 专用隔离 Worker/Sidecar + Node 24 `node:sqlite` + 25+ 静态分析棘轮（Ratchets）** 把重 I/O、数据库与原生崩溃彻底移出主线程，并辅以**零知识 Cloud Relay（E2EE v2）**与 **Structured Chat ↔ Raw Terminal 双模自动降级**机制。

- **本次建议**：**推荐直接评估试用，或作为团队多 Agent 研发工作台首选候选**；MIT 许可也使其非常适合作企业内部定制或插件化扩展。
- **采用前提**：依赖用户自带的 Coding Agent 订阅与 CLI；若使用 Slack / Linear / GitHub 云端事件触发 Bots，需接入托管 Connector 服务（该部分代码在私有仓 `stablyai/orca-cloud`）；源码自建需 Node.js 24+ 与完整工具链。
- **关键证据缺口**：本次为源码与文档深度研究，未在本机执行 Electron 构建、Playwright Golden E2E 或移动端配对实测，真实内存占用与多 Worktree 并发体验待实测验证。

---

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | MIT 开源的跨平台并行 Agent IDE 与多宿主编排运行时（Desktop / Mobile / Web / `orcad` / CLI），面向并行驱动多款自带订阅 CLI Coding Agent 的开发者与工程团队 |
| 项目标识 | `stablyai--orca` |
| 上游仓库 / 官方文档 | [github.com/stablyai/orca](https://github.com/stablyai/orca) · [README.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/README.md) · [docs/](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/docs) |
| 研究依据 | `main` 分支固定 commit `cf0114351f793dfe1bfccef40aa053aff492374f`（2026-12-03 20:34 -0800，最新 release `v1.4.288`，`package.json` 内部版本 `1.4.214`）；GitHub 元数据查询日期 2026-12-04 |
| 源码快照链接 | [stablyai/orca@cf011435](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f) |
| 研究日期 | 2026-12-04 |
| 研究深度 | 标准研究（全仓源码核对 + 文档审计，浅克隆 `--depth 50`，无本机构建与运行时实测） |
| 研究问题 | Orca 的完整功能模块体系是什么？如何支撑 45+ CLI Agent 并行开发、Bots 编排、多进程隔离与零知识移动端中继？架构取舍、采用边界与可借鉴设计有哪些？ |
| 范围 | 根仓库桌面/无头运行时（`src/`、`native/`、`skills/`）、移动端（`mobile/`）与开源云端中继（`cloud/`）；不含私有仓 `stablyai/orca-cloud` |
| 许可证依据 | **MIT License**（源码核对：[LICENSE](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/LICENSE)、[cloud/README.md#L10-L11](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/README.md#L10-L11)） |

---

## 2. 主要问题与项目价值

| 用户 / 场景 | 具体问题 | 常见解决方式 | Orca 的解决方式 | 价值及边界 |
| --- | --- | --- | --- | --- |
| 同时并行跑多个 Coding Agent | 多个 Agent 改同一目录互相覆盖，开十几个终端窗口难以监控谁卡在审批、谁已完成 | 手动建 Git Worktree + 多终端标签页轮询检查 | 以 Git Worktree 与 Folder Workspace 为一等公民，支持休眠/恢复、Combined Diff 行级批注回传 Agent 与 Agent Hook 状态感知 | 高效管理并行 Agent 舰队；用户需自带各 CLI 订阅与本地安装 |
| 既想用结构化 Chat 体验又不想放弃长尾 CLI 工具 | 纯 Chat 壳只能支持少数 SDK，纯终端壳缺少结构化卡片、Diff 批注与会话恢复 | 在多个专用客户端之间来回切换 | 提供 Structured Native Chat（Claude/Codex/Pi/20+ ACP）与 Raw Terminal 双向切换，结构化创建被确定性拒绝时自动降级为终端模式 | 覆盖 45+ CLI Agent 同时不牺牲头部 Agent 的结构化体验；多协议适配层维护复杂度高 |
| 多终端高频输出拖垮 Electron 应用 | 几十个 PTY + 文件监听 + SQLite 读写容易让 Electron 主线程卡死、V8 内存溢出或窗口关闭后终端中断 | 限制并发数量或改用纯命令行 tmux | 独立 PTY 守护进程（脱离窗口存活，支持原子接管 Socket）+ 30+ 隔离 Worker/Sidecar + 冷停靠内存优化 | 窗口崩溃/重启不断终端，高并发下界面流畅；跨进程架构与调试复杂度极高 |
| 外出通过手机或 Slack/Linear 驱动本地/远程开发机 | 内网开发机无法公网直连，团队协作事件（PR/Issue/Slack）难以无缝派发给本地 Agent | 配置 FRP/Tailscale + SSH 终端，体验割裂 | `orcad` 无头运行时 + 零知识 Cloud Relay（E2EE v2）+ 原生上架的 iOS/Android 伴侣 App + Orca Bots（Markdown 记忆 + Slack/Linear/GitHub 触发） | 随时随地安全接管，开箱体验成熟；Slack/Linear/GitHub 云端事件接收依赖托管 Connector |

---

## 3. 功能模块全景

Orca 的用户可见功能按 **8 个功能域**组织，横跨 Electron 桌面端、`orcad` 无头服务端、`orca` CLI、Expo React Native 移动端与 Hono Cloud Relay。

| 功能域 | 子模块 | 用户入口 / 交互形态 | 核心机制与状态归属 | 对应源码 / 架构映射 | 边界与限制 |
| --- | --- | --- | --- | --- | --- |
| **1. 多 Agent 运行与双模态交互** | 45 种 CLI Agent 目录、Native Chat 与 Raw Terminal 双向切换、Agent Hooks 状态感知、多账户切换与用量统计 | 顶部 Tab 栏、新建 Worktree 弹窗、Chat/Terminal 切换、Settings → Usage & Accounts | 终端模式走 PTY Daemon + Agent Hook Server；结构化 Chat 走 `StructuredAgentSessionHost` + SQLite Journal + 适配器路由（Claude / Codex / Pi / 20+ ACP）；用量与切号在独立 Worker 执行 | [tui-agent.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/shared/agent-launch/catalog/tui-agent.ts#L1-L46) · [acp-launch-registry.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/acp/launch/acp-launch-registry.ts) · [structured-agent-session-host.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/native-chat/agent-session-wire/host/structured-agent-session-host.ts) | 45 种 Agent 均可走终端，但结构化 Chat 仅限已注册适配器；不内置 CLI（刻意排除 95MB Claude SDK CLI），需用户自带 |
| **2. Orca Bots 与多 Agent 编排** | Bot 生命周期、明文 Markdown 记忆（`SOUL.md` / `MEMORY.md`）、Bot 群组、外部连接器（Slack / Linear / GitHub / Google / Composio）、Coordinator-Worker 编排 | 侧边栏 Bots、Slack/Linear/GitHub 触发、`orca bots` / `orca orchestration` CLI | 每个 Bot 驻留隐藏 Folder Workspace，`BotController` 串行管理 `SOUL.md`/`MEMORY.md`；编排与群组消息落 `node:sqlite`（`bots-db-worker`、`orchestration-reader`），支持跨机联邦 Peer Mail Relay | [bot-controller.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/bots/bot-controller.ts) · [src/main/runtime/orchestration](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/runtime/orchestration) · [skills/orchestration](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/skills/orchestration) | Slack/Linear/GitHub 云端事件接收依赖托管 Connector（代码在私有仓 `stablyai/orca-cloud`）；Team Policy 可全局禁用主机 Bots |
| **3. Worktree、Folder 与代码审阅** | 并行 Git Worktree、Folder Workspace、休眠/恢复（Sleep/Resume）、稀疏检出、Combined Diff 行级批注回传 Agent、GitHub/GitLab/Bitbucket/Azure DevOps/Linear/Jira 任务面板 | 左侧 Workspace 树、`Cmd+J` 跳转、Source Control / Diff 面板、Tasks 页面 | `worktrees:create` 串行锁 + 插件钩子 + 生命周期事件；Git 监听采用 narrow-watch + polling 降级；Diff 行级批注直接回注 Agent 对话 | [register-worktree-create-handlers.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/ipc/worktrees/create/register-worktree-create-handlers.ts#L45-L120) · [combined-diff](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/renderer/src/components/editor/combined-diff) · [src/main/github](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/github) | Folder Workspace 为一等公民（非必须 Git）；SSH 托管仓库禁止直接走本地 `worktrees:create` |
| **4. 独立 PTY 守护与自由分屏** | 持久化终端守护、Split Anything 自由拖拽分屏、冷停靠（Cold-Park）内存优化、Ghostty/Kitty/Warp 终端配置导入 | 任意 Tab 拖拽分屏、独立/浮动终端、快速命令 | PTY 托管在 `daemon-entry` 独立进程，优先调 Rust `orca-terminal-host`（`portable-pty`）并回退 `node-pty`/ConPTY；窗口重启可无损重连；隐藏终端自动背压与冷停靠 | [daemon-entry.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/daemon-entry.ts) · [pty-backend.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/pty/rust-pty-host/pty-backend.ts#L130-L161) · [native/orca-terminal-host](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/native/orca-terminal-host) | Electron 下 Rust PTY Host 默认需环境变量 `ORCA_USE_RUST_PTY_HOST=1` 开启，Bun standalone `orcad` 下为必需 |
| **5. 内置浏览器、模拟器与 Computer Use** | 嵌入式 Chromium、Design Mode（点选抓取 HTML/样式/选择器给 Agent）、扩展与密码导入、iOS Simulator / Android Emulator 联动、桌面 Computer Use | 分屏内 Browser Pane、Design Mode 开关、Emulator Pane、`orca browser/emulator/computer` CLI | 浏览器支持 CDP、Element Grab 与 WebAuthn；模拟器经 `serve-sim`(iOS) 与 `scrcpy`/MJPEG/AVCC(Android) 投屏控制；Computer Use 走 `computer-sidecar` + 平台原生模块（macOS Swift / Linux / Windows） | [src/main/browser](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/browser) · [src/main/emulator](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/emulator) · [src/main/computer](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/computer) · [native/computer-use-macos](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/native/computer-use-macos) | macOS Computer Use 依赖 TCC 辅助功能/录屏权限 |
| **6. 远程执行宿主（SSH / WSL / `orcad` / Cloud VM）** | 无头服务端 `orcad`（`orca serve`）、SSH 宿主机、Windows WSL 无缝集成、按工作区创建的云端 Ephemeral VM | 新建 Worktree 时选 Run On 目标、Settings → Hosts / SSH | `orcad` 脱离 Electron 独立运行完整 `OrcaRuntimeService`（支持 Node 24 / Bun standalone）；WSL 经 `src/wsl-guest/` 客体中继同步 Hook 与网络；统一抽象 `ExecutionHostId` | [src/main/orcad/main.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/orcad/main.ts) · [src/main/wsl](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/wsl) · [src/main/ephemeral-vm](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/ephemeral-vm) | WSL 休眠发行版采取显式唤醒策略，避免后台扫描误唤醒已停止实例 |
| **7. 移动端伴侣与零知识云端中继** | 局域网直连（`ws:6768`）与 Cloud Relay 自动切换、扫码配对、移动端实时终端/Chat/Diff/语音听写、APNs/FCM 离线推送 | Settings → Mobile 扫码配对；iOS App Store / Google Play / APK 客户端 | `OrcaRuntimeRpcServer` + `DesktopRelayService` 连接 `cloud/apps/relay`（Director/Cell）；端到端加密 `orca-mobile-e2ee` v2（X25519 + HKDF + XSalsa20/AES-GCM）；`MobileEndpointSupervisor` 管理直连探测与滞后切换 | [desktop-relay-service.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/runtime/mobile-cloud-relay/desktop-relay-service.ts) · [mobile-endpoint-supervisor.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/mobile/src/transport/connection/mobile-endpoint-supervisor.ts) · [cloud/apps/relay](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/apps/relay) | Relay 仅拼接密文帧不可解密；FCM 离线折叠策略不保证历史告警逐条必达（[cloud/README.md#L52-L53](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/README.md#L52-L53)） |
| **8. 自动化、Skills、MCP、插件与辅助工具** | Automations（定时/事件）、Skills 管理与分享、MCP Server 与 stdio-bridge、隔离插件系统、AI Vault 全文会话检索、离线语音听写、PDF/Mermaid/Notebook 预览 | 侧边栏 Automations / Plugins / Skills、语音快捷键、文件预览 | 插件运行于独立 `plugin-host-entry` worker 与沙箱 iframe；语音听写基于 `transcribe-cpp` 在 `stt-worker` 离线推理；会话检索由 `session-scanner` + `session-search-worker` 索引 | [src/main/automations](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/automations) · [src/main/plugins](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/plugins) · [src/main/speech](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/speech) · [src/main/ai-vault-search](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/ai-vault-search) | 离线语音听写依赖平台可选包 `@transcribe-cpp/*`；Skill 分享链接编译期绑定发版 commit |

---

## 4. 核心能力与边界

| 能力 | 实现方式及前提 | 能力边界 | 证据类型 | 证据引用 |
| --- | --- | --- | --- | --- |
| 45+ CLI Coding Agent 并行编排 | 原生提供（用户自带订阅与本机 CLI） | 终端模式覆盖全部 45+ Agent；Structured Native Chat 仅限 Claude/Codex/Pi 及 20+ ACP 适配器 | 源码核对 | [tui-agent.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/shared/agent-launch/catalog/tui-agent.ts#L1-L46) · [agent-launch-executor.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/agent-launch/agent-launch-executor.ts#L156-L186) |
| 持久化终端守护与跨重启重连 | 原生提供（独立 `daemon-entry` 进程 + POSIX 原子接管协议） | Windows 需额外处理 ConPTY 管道关闭竞争；Rust PTY Host 在 Electron 中当前为 opt-in | 源码核对 | [src/main/daemon/AGENTS.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/AGENTS.md#L8-L50) · [pty-backend.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/pty/rust-pty-host/pty-backend.ts#L130-L161) |
| 内置浏览器 Design Mode + 移动模拟器 + Computer Use | 原生提供（支持点选抓取元素、iOS/Android 模拟器投屏与跨平台桌面操控） | macOS 桌面操控需授权 TCC 辅助功能与录屏权限 | 源码核对 | [src/main/browser](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/browser) · [src/main/emulator](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/emulator) |
| 零知识移动端伴侣与 E2EE 云端中继 | 原生提供（App Store / Google Play 正式上架 + 开源 `cloud/` 中继） | 生产部署 Terraform 与托管外部 Connector 位于私有仓 `stablyai/orca-cloud` | 源码核对 + 官方文档 | [cloud/README.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/README.md#L17-L71) · [mobile-e2ee-v2-contract.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/shared/remote-runtime/e2ee/mobile-e2ee-v2-contract.ts#L54-L120) |
| 多账号用量统计与自动切号 | 原生提供（支持 Claude / Codex 多账号池与独立 Worker 用量扫描） | 依赖上游 CLI/订阅账号状态，非独立跨协议模型代理网关 | 源码核对 | [src/main/claude-accounts](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/claude-accounts) · [src/main/codex-accounts](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/codex-accounts) |
| 插件扩展生态（主题/面板/语言/钩子） | 原生提供（`plugin-host-entry` Worker + 沙箱 iframe + 源码即时转译） | 仅在受控插件宿主边界内运行，无法直接阻塞主线程 | 源码核对 | [src/main/plugins](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/plugins) |

---

## 5. 总体架构

交互式架构图请查看：[architecture.html](assets/architecture.html)（已通过 `diagram-design` 结构与几何自检）。下方为 GitHub 可读的 Mermaid 概览：

```mermaid
flowchart LR
  subgraph UI["多端界面与外部入口"]
    Renderer["Desktop Renderer (React 19 + Monaco + xterm)"]
    Mobile["Mobile App (Expo RN + WebView 终端)"]
    CLI["Web 端 & orca CLI"]
    Ext["Slack / Linear / GitHub (托管 Connector)"]
  end

  subgraph Core["Orca 核心运行时 (Electron Main 或无头 orcad)"]
    Runtime["OrcaRuntimeService & OrcaRuntimeRpcServer"]
    Agent["双模 Agent 引擎 (Structured Chat / 自动降级)"]
    Daemon["独立 PTY 守护 (daemon-entry / Rust PTY Host)"]
    Workers["30+ 隔离 Worker / Sidecar (SQLite / Watcher / Plugin / STT)"]
    WB["Worktree / Diff · Chromium Design Mode · 模拟器 · Computer Use"]
    Store["node:sqlite (Node 24 / Bun) · SOUL.md / MEMORY.md"]
  end

  subgraph Hosts["执行宿主与云端边界"]
    Bots["45+ CLI Agents (自带订阅)"]
    Env["Local Worktree / SSH / WSL / Ephemeral VM"]
    Relay["Cloud Relay (Director/Cell 9态拼接) & Push"]
  end

  Renderer --> Runtime
  Mobile -. "LAN / E2EE v2 Relay" .-> Runtime
  CLI --> Runtime
  Ext -. "Connector" .-> Runtime
  Runtime --> Agent
  Runtime --> Daemon
  Agent --> Workers
  Daemon --> Workers
  Workers --> WB
  WB -.-> Store
  Runtime -.-> Relay
  Agent --> Bots
  Daemon --> Env
```

| 组件 / 层 | 职责 | 接口与依赖 | 关键源码位置 |
| --- | --- | --- | --- |
| Electron 主进程 / 无头 `orcad` | 承载 `OrcaRuntimeService`、`OrcaRuntimeRpcServer`、IPC 懒注册、Bots Controller、Orchestration 与布局/侧边栏事实源 | Node.js 24+ / Bun standalone、Preload `contextBridge`（80+ 领域 Bridge API） | [src/main/index.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/index.ts) · [orca-runtime.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/runtime/orca-runtime.ts) · [orcad/main.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/orcad/main.ts) |
| 独立 PTY 守护进程与原生组件 | `daemon-entry` 脱离主窗口托管终端；`native/` 提供 Rust PTY Host、`orca-sidecar`、Swift Computer Use 与系统原生模块 | Unix Domain Socket / 命名管道、`portable-pty` / `node-pty` / ConPTY | [daemon-entry.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/daemon-entry.ts) · [native/orca-terminal-host](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f/native/orca-terminal-host) |
| 30+ 专用 Worker / Sidecar 进程池 | 隔离 SQLite 读写、Profile 持久化、`@parcel/watcher` 原生崩溃、插件执行、离线语音听写、会话检索与主线程卡死看门狗 | `process.parentPort` / IPC RPC / 子进程通信 | [main-build-entry-points.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/config/build-plugins/main-build-entry-points.ts#L6-L108) · [backend-entry.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/backend/backend-entry.ts) |
| 移动端 (`mobile/`) 与云端中继 (`cloud/`) | Expo RN 伴侣 App（内置 WebView xterm 与 libsodium）+ Hono Director/Cell 零知识中继与 APNs/FCM 推送网关 | WebSocket + E2EE v2（X25519 + XSalsa20/AES-GCM）+ PostgreSQL/SQLite | [mobile/package.json](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/mobile/package.json) · [cloud/apps/relay/src/app.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/apps/relay/src/app.ts) |
| 持久化存储层 | Profile 主状态、Chat Journal、Bots/Orchestration、GitHub 缓存统一使用 `node:sqlite`；Bot 记忆使用明文 Markdown | Node 24 内置 `DatabaseSync`（兼容 Bun，WAL 修复与 256 语句缓存） | [sync-database.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/sqlite/sync-database.ts#L36-L100) · [loading-store/store.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/persistence/loading-store/store.ts#L92-L94) |

---

## 6. 核心流程与关键概念

交互式流程图请查看：[core-flow.html](assets/core-flow.html)（涵盖 Worktree 创建与双模启动/降级，以及移动端零知识中继 E2EE v2 握手）。

```mermaid
sequenceDiagram
  participant UI as Renderer / CLI
  participant Main as Electron Main / orcad
  participant Launch as openAgentLaunch
  participant Chat as StructuredAgentSessionHost
  participant PTY as daemon-entry (PTY)

  UI->>Main: worktrees:create (本地或远程 Target)
  Main->>Main: 串行锁 + 插件钩子 + 创建 Worktree/Folder
  Main->>Launch: createWorktreeWithStartupAgent -> openAgentLaunch
  Launch->>Launch: resolveAgentLaunchModeOnHost
  alt 宿主支持 Structured Chat
    Launch->>Chat: createStructuredSession (Claude/Codex/Pi/ACP)
    Chat-->>UI: SQLite Journal + snapshot/appended 帧流
    Note over Launch,PTY: 若返回确定性拒绝 -> 自动降级为 Terminal 模式
  else Terminal 模式或降级回退
    Launch->>PTY: pty:spawn -> daemon-entry -> Rust PTY Host / node-pty
    PTY-->>UI: 持久终端流 + Agent Hook 状态事件
  end
  Note over Main,Launch: 表面发布前失败/取消 -> recoverCreatedWorkspace() 清理孤儿工作区
```

### 代表性端到端路径追踪（源码核对）

1. **路径 A（Worktree 创建与双模 Agent 启动/降级）**：
   - 渲染进程 `runCreateAttempt()`（[worktree-create-attempt.ts#L16-L61](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/renderer/src/store/slices/worktrees/create/worktree-create-attempt.ts#L16-L61)）按 `RuntimeClientTarget` 分流至本地 `worktrees:create` IPC 或远程宿主；主进程 `registerWorktreeCreateHandlers()`（[register-worktree-create-handlers.ts#L45-L120](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/ipc/worktrees/create/register-worktree-create-handlers.ts#L45-L120)）执行 WSL 写保护、项目串行锁、插件钩子并创建 Worktree/Folder。
   - 随后 `openAgentLaunch()`（[agent-launch-executor.ts#L58-L215](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/agent-launch/agent-launch-executor.ts#L58-L215)）核验宿主能力：若走 Structured Chat，则通过 `StructuredAgentSessionHost`（[structured-agent-session-host.ts#L29-L156](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/native-chat/agent-session-wire/host/structured-agent-session-host.ts#L29-L156)）路由至具体适配器并写入 SQLite Journal；若收到确定性拒绝（`isDefinitiveAgentSessionCreateRefusal`, L178），自动降级为 `pty:spawn` → `daemon-entry` → `spawnUnifiedPty()`（[pty-backend.ts#L133-L161](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/pty/rust-pty-host/pty-backend.ts#L133-L161)）。若表面发布前发生失败或取消，`recoverCreatedWorkspace()`（L206-L210）自动清理孤儿工作区。
2. **路径 B（移动端经 Cloud Relay 建立 E2EE v2 会话）**：
   - 桌面端 `DesktopRelayService`（[desktop-relay-service.ts#L42-L120](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/runtime/mobile-cloud-relay/desktop-relay-service.ts#L42-L120)）按需通过 `RelaySessionBroker` 向 Director 申请 Cell；移动端 `MobileEndpointSupervisor`（[mobile-endpoint-supervisor.ts#L34-L90](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/mobile/src/transport/connection/mobile-endpoint-supervisor.ts#L34-L90)）在局域网直连与 Relay 间平滑切换。
   - 走 Relay 时，`MobileRelayE2eeLink`（[mobile-relay-e2ee-link.ts#L57-L90](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/mobile/src/transport/encryption/mobile-relay-e2ee-link.ts#L57-L90)）将 `e2ee_hello` 嵌入 WebSocket Upgrade Header 并在微任务中预计算 ECDH 共享密钥，消除额外 RTT；Cell 按 9 态单调状态机（[splice-state-machine.ts#L1-L34](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/packages/relay-contract/src/splice-state-machine.ts#L1-L34)）纯密文拼接两端；客户端通过 `validateMobileE2EEV2Handshake()`（[mobile-e2ee-v2-contract.ts#L54-L108](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/shared/remote-runtime/e2ee/mobile-e2ee-v2-contract.ts#L54-L108)）校验钉扎桌面公钥与完整 Transcript 后启用 XSalsa20-Poly1305 / AES-256-GCM 加密通信。

| 核心概念 / 抽象 | 含义 | 在流程中的作用 | 源码 / 资料依据 |
| --- | --- | --- | --- |
| `StructuredAgentSessionHost` | 统一封装多协议结构化聊天与 SQLite Journal 的宿主 | 支持 Claude/Codex/Pi/20+ ACP 的帧流推送与重启租约对账（`reconcileRestartLeases`） | [structured-agent-session-host.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/native-chat/agent-session-wire/host/structured-agent-session-host.ts#L29-L156) |
| POSIX 原子 Socket 接管协议 | `daemon-entry` 退出不 unlink，新进程用 `.p<hex>` + `link` + 探活 + 单次 `rename` 原子替换 | 彻底消除守护进程重启切换间隙与误删存活终端风险 | [src/main/daemon/AGENTS.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/AGENTS.md#L8-L50) |
| `ExecutionHostId` & `orcad` | 统一抽象本地、SSH、WSL、远端无头服务器与 Ephemeral VM | 渲染进程与 CLI 用同一套 RPC/UI 驱动任意位置的开发机 | [src/main/orcad/main.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/orcad/main.ts) |
| 9 态 Splice 状态机 + E2EE v2 | Relay 仅按单调状态机拼接密文，客户端钉扎公钥与 Transcript 派生密钥 | NAT 穿透零配置、零知识隐私保障且兼顾弱网首包延迟 | [splice-state-machine.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/packages/relay-contract/src/splice-state-machine.ts#L1-L34) |

---

## 7. 关键设计与取舍

| 设计 | 实现及证据 | 带来的收益 | 代价 / 限制 | 成立条件 |
| --- | --- | --- | --- | --- |
| **30+ 专用 Worker/Sidecar 隔离 + 25+ 静态棘轮治熵** | SQLite/Watcher/Plugin/STT 全拆独立进程，CI 跑 `check:main-sync-fs-ratchet`、`audit:anti-slop` 等棘轮（[main-build-entry-points.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/config/build-plugins/main-build-entry-points.ts#L6-L108)、[package.json](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/package.json#L50-L86)） | 几十个并发 Agent 与高频 PTY 输出下主线程不卡顿、原生崩溃不拖垮全应用、架构不易腐化 | 构建管线、跨进程清理（Windows 孤儿进程/Linux fd 监控）与排障复杂度极高 | 具备高强度自动化 CI 与工程治理纪律的团队 |
| **双模同源 + 确定性拒绝自动降级** | `openAgentLaunch` 先探结构化会话，遇确定性拒绝无缝回退 PTY 终端（[agent-launch-executor.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/agent-launch/agent-launch-executor.ts#L156-L186)） | 既拿下 45+ CLI Agent 长尾兼容，又为头部 Agent 提供富交互与 Chat↔Terminal 无损切换 | 需长期维护 Claude/Codex/Pi/20+ ACP 多协议适配层与 Journal 同步 | 面向多工具并存的开源开发者生态 |
| **POSIX 终端守护无清理器原子接管** | 禁止第三方删旧 Socket，用 `link` + 探活 + `rename` 原子替换（[daemon/AGENTS.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/AGENTS.md#L8-L50)） | 实测 ~14,500 次探测零间隙，终结终端守护切换失联顽疾 | 退出后会遗留死 Socket 路径直至下次替换；依赖 POSIX 语义 | Linux / macOS / WSL2 持久化终端守护场景 |
| **Node 24 `node:sqlite` + Rust PTY Host 混合演进** | 摒弃 `better-sqlite3` 改用内置 `node:sqlite`（兼容 Bun），引入 Rust `orca-terminal-host`（[sync-database.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/sqlite/sync-database.ts#L36-L100)） | 消除原生 SQLite ABI 重编译痛苦，大幅改善 `orcad` 单文件无头分发体验 | 强绑定 Node 24+，过渡期需双轨维护 Rust PTY Host 与 `node-pty`/ConPTY | 跨平台桌面与无头服务器双形态分发 |
| **零知识 E2EE v2 Relay（Upgrade 头嵌 Hello + ECDH 预计算）** | `MobileRelayE2eeLink` 重叠握手与密钥计算，Cell 仅做 9 态密文拼接（[mobile-relay-e2ee-link.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/mobile/src/transport/encryption/mobile-relay-e2ee-link.ts#L57-L90)） | 零端口转发穿透 NAT、云端无法解密代码/终端、弱网首包延迟低 | 客户端加密与双链路监督逻辑复杂；离线推送仍经独立 Push 网关 | 需要随时随地用手机控制内网开发机的研发团队 |

---

## 8. 适用与不适用场景

| 场景 / 需求 | 适配判断 | 理由与证据 | 前提 / 需补齐的能力 |
| --- | --- | --- | --- |
| 日常多 Coding Agent 并行开发（macOS / Windows+WSL / Linux） | **适合** | 45+ CLI Agent 开箱支持、Worktree 休眠/Diff 批注、持久化 PTY 守护与正式签名安装包齐备 | 用户自带 Claude Code / Codex / OpenCode 等订阅与 CLI |
| 团队级研发工作流整合（PR / Issue / Slack / Linear / Jira） | **适合** | 原生覆盖 GitHub/GitLab/Bitbucket/Azure DevOps/Linear/Jira 任务面板与 Orca Bots 编排 | 若需 Slack/Linear/GitHub 云端实时事件触发，需接受托管 Connector 或自建桥接 |
| 商业二次开发、企业内部定制或插件化扩展 | **适合** | 根仓与 `cloud/` 均为 **MIT 许可证**，且内置隔离插件系统与完整 `orca` CLI | 需注意 Slack/Linear 托管 Connector 与生产 Terraform 不在公开仓内 |
| 需要本地跨协议模型代理网关（如统一转发 OpenAI/Anthropic/Gemini API Key） | **有条件适合** | Orca 主打“自带 CLI 订阅 + 多账号切号”，未内置类似 Vibex 的跨协议 LLM 路由网关 | 需在外部配合 LiteLLM / CLIProxy / Vibex ModelGateway 使用 |
| 极低内存占用、拒绝 Electron/Chromium 的极简原生环境 | **不适合** | 尽管做了 Cold-Park 与 30+ Worker 隔离，桌面端本质仍是 Electron + React + Monaco + xterm.js | 若追求纯原生低内存体验，可优先看 **Vibex**（Rust GPUI）或纯终端 TUI |

---

## 9. 优点、局限与成熟度

| 优点 / 局限 | 具体事实及证据 | 适用条件 | 对采用的影响 |
| --- | --- | --- | --- |
| **优点：极高工程成熟度与社区规模** | 2026-12-04 录得 **154,733 Stars / 9,934 Forks / 6,277 Issues / 4,422 PRs**（PR 编号超 `#56500`），日更发布至 `v1.4.288`，配 57 个 CI Workflow、3,393 个单测、216 个性能契约与 13 个 Playwright Golden E2E | 寻求长期稳定、低踩坑率主力工具的个人与团队 | 生态风险与维护中断风险显著低于早期个人项目 |
| **优点：MIT 许可 + 全平台正式分发** | macOS（DMG/Homebrew）、Windows（含 WSL 深度集成）、Linux（AppImage/AUR）、iOS App Store、Google Play 全渠道可用 | 企业合规审查与跨操作系统团队协作 | 落地阻力极低，可直接引入团队 |
| **局限：核心云端连接器与生产编排不在开源仓** | `cloud/README.md:30-34, 68-71` 明确托管 Connector 服务与生产 Terraform 位于私有仓 `stablyai/orca-cloud` | 需要完全私有化离线部署 Slack/Linear 事件驱动 Bots 的组织 | 自托管 Relay 没问题，但外部 SaaS 事件触发需自行对接或使用官方托管服务 |
| **局限：多进程架构庞大，源码二次开发门槛高** | 超过 4 万个文件、30+ Worker 入口、Node 24 + Rust + Swift + C++ 混合栈与 25+ 严苛静态棘轮 | 计划深度 Fork 魔改内核的团队 | 建议优先通过其插件机制与 `orca` CLI 扩展，而非直接硬改内核 |

**维护与社区信号（查询日期：2026-12-04）**：GitHub 154,733 Stars、9,934 Forks；创建于 2026-03-17，最新推送 `2026-12-04T04:35:36Z`，最新 Release `v1.4.288`（2026-12-04），呈现高频日更、强工程化治理的成熟开源产品态势。

---

## 10. 上手路径与验证情况

### 最小上手路径（官方说明，未在本机执行）

1. **安装客户端**：macOS 可直接通过 Homebrew Cask 或 GitHub Releases 安装；Windows/Linux 下载对应安装包；移动端从 App Store / Google Play 安装 Orca Companion。
2. **准备自带 Coding Agent**：确保本机已安装并登录至少一个 CLI Agent（如 `claude`、`codex`、`opencode`、`grok` 等）。
3. **创建并行工作区**：打开仓库，新建 Git Worktree（或直接打开 Folder Workspace），选择启动 Agent（Structured Chat 或 Terminal 模式），并通过分屏并排查看 Combined Diff、内置浏览器 Design Mode 或终端。
4. **远程与移动端配对**：在远程 Linux/macOS 开发机运行 `orca serve`（`orcad`），或在桌面端 Settings → Mobile 扫码绑定手机端。

### 验证记录

| 问题 / 假设 | 方法与环境 | 输入 / 配置 | 实际结果 | 支持的结论与限制 | 产物 / 证据 |
| --- | --- | --- | --- | --- | --- |
| 全仓模块、Worktree 双模启动、PTY 守护与 E2EE 中继核对 | 本地只读源码审计（commit `cf011435`，`--depth 50` 浅克隆） | 核对 `src/`、`native/`、`mobile/`、`cloud/`、`config/` 与 `docs/` | 完成 8 大功能域、30+ Worker 分层与 2 条核心端到端路径源码定位 | 可证实架构隔离、降级策略、E2EE v2 与 9 态拼接契约；**不能证明**本机实测内存占用或云端托管 Connector 实际表现 | 本报告第 3–6 节永久源码链接 |
| GitHub 维护信号与发版状态 | `gh repo view stablyai/orca`（2026-12-04） | 公开仓库元数据 | 获取 Stars (154,733)、Forks (9,934)、License (MIT)、Latest Release (`v1.4.288`) | 反映 2026-12-04 当日实时维护状态 | 本报告第 1、9 节 |
| 架构图与流程图结构/几何检查 | `diagram-design` `self_check.py` & `verify_geometry.py` | `assets/architecture.html`、`assets/core-flow.html` | 全部通过（`OK`，0 finding） | 确认文字不溢出、连线不重叠、边界清晰；不替代源码事实核验 | [architecture.html](assets/architecture.html) · [core-flow.html](assets/core-flow.html) |

---

## 11. 研究结论与可借鉴点

- **本次建议**：**推荐直接试用并作为多 Coding Agent 研发工作台的主力候选**。Orca 在工程治理、跨平台分发、并行 Worktree 体验、移动端 E2EE 中继与 MIT 开源合规性上均已达到极高成熟度。
- **采用条件**：团队已使用自带订阅的 CLI Coding Agent，且不强依赖完全离线私有化的 Slack/Linear 云端事件连接器。
- **可借鉴设计**：
  1. **静态分析棘轮（Ratchets）治熵**：用自动化检查脚本锁定“禁止主线程同步 fs/spawn”、“禁止破坏模块导入边界”、“禁止热路径宽选择器”，将架构纪律固化进 CI。
  2. **POSIX 守护进程无清理器原子接管**：凡涉及本机常驻 Daemon Socket 升级/重启，均可借鉴 `.p<hex>` + `link` + 探活 + `rename` 协议，彻底消除切换空窗期。
  3. **Structured Chat 与 Terminal 双模自动降级**：构建 Agent 平台时，对无法满足结构化协议的 Agent 自动降级到 PTY，既保长尾覆盖又保核心体验。
  4. **E2EE v2 Upgrade Header 嵌入 Hello + 微任务预计算 ECDH**：移动端弱网穿透中继降低首包延迟的极佳范式。
  5. **Node 24 `node:sqlite` + 明文 `SOUL.md`/`MEMORY.md` 混合持久化**：结构化状态走免编译 SQLite，Agent 人格与长期记忆保持人类可读可编辑的 Markdown。
- **关键未决问题**：同时打开 10+ Worktree 与内置浏览器/模拟器时 Electron 的真实内存与 CPU 曲线；开源 `cloud/` 中继在自托管环境下的完整运维成本；`stablyai/orca-cloud` 私有部分未来是否会限制社区功能演进。
- **反例与推荐边界**：若核心诉求是极低内存纯原生桌面（无 Electron）、需要内置跨协议本地模型路由网关、或强依赖 Android 实体手机 Shizuku 虚拟屏控制，应重点对比 **Vibex (`vibex-ai/vibex`)**。

---

## 参考资料与相关产物

- 官方仓库：[stablyai/orca](https://github.com/stablyai/orca)（固定快照：[cf011435](https://github.com/stablyai/orca/tree/cf0114351f793dfe1bfccef40aa053aff492374f)）
- 关键源码与设计文档：[AGENTS.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/AGENTS.md) · [daemon/AGENTS.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/src/main/daemon/AGENTS.md) · [cloud/README.md](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/cloud/README.md) · [main-build-entry-points.ts](https://github.com/stablyai/orca/blob/cf0114351f793dfe1bfccef40aa053aff492374f/config/build-plugins/main-build-entry-points.ts)
- 本报告图表：[总体架构图](assets/architecture.html) · [核心工作流与移动端 E2EE v2 中继流程图](assets/core-flow.html)
- 关联项目研究：[Vibex (`vibex-ai/vibex`) 研究报告](../vibex-ai--vibex/README.md)
