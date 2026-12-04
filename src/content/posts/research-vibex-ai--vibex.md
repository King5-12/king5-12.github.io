---
title: "Vibex 研究报告"
pubDatetime: 2026-12-04T13:13:08+08:00
description: "Vibex（vibex-ai/vibex）是一款基于 Rust + GPUI / Native Shell / Ratatui 打造的本地优先（local-first）多 AI Coding Agent 原生工作台与单权威运行时，通过 Agent Client Protocol (ACP) 统一编排"
tags: ["research"]
---

# Vibex 研究报告

## 结论摘要

**Vibex**（`vibex-ai/vibex`）是一款基于 **Rust + GPUI / Native Shell / Ratatui** 打造的本地优先（local-first）多 AI Coding Agent 原生工作台与单权威运行时，通过 **Agent Client Protocol (ACP)** 统一编排 Claude Code、Codex、OpenCode、Grok、Pi、DeepSeek Harness 等 33+ 种 Coding Agent。它最核心的工程价值体现在四点：一是**单权威运行时（`DesktopRuntime` + `DesktopHomeLock`）+ 薄多端客户端**（Desktop / TUI / Mobile / Telegram & 飞书 IM / Operator 58 工具），彻底避免多端状态脑裂；二是将内嵌浏览器（CDP）、桌面自动化（Cua）、Android 虚拟屏手机控制（Shizuku 反向 RPC）与跨 Agent 委派全部封装为**带会话隔离 Token 的 Loopback MCP 总线**，让任意 ACP Agent 开箱获得“看屏幕+控设备+协作”能力；三是采用**人机双通道隔离**（人看 Screencast 帧纹理与审批卡，Agent 读 AXTree 与诊断日志）；四是内置**4 协议本地模型网关**与不污染宿主配置的作用域注入。

- **本次建议**：**重点参考架构与持续观察 / 个人与极客团队试用**；若计划做商业二次开发或闭源托管，需优先评估其 **GNU AGPLv3** 强传染性许可证边界。
- **采用前提**：能接受 `0.1.x` 早期高频演进节奏、未签名桌面/移动安装包，以及单核心作者主导的维护结构。
- **关键证据缺口**：本次为源码与文档深度研究，未在本机编译运行 Rust 工作区或实测真实模型/浏览器/Android 虚拟屏交互，实际内存占用、长会话稳定性和各上游 ACP Adapter 兼容性待实测验证。

---

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 本地优先、纯 Rust 原生渲染的多 Coding Agent 编排工作台与单权威运行时（覆盖 Desktop / TUI / Mobile / Headless Server / IM），面向同时驾驭多款 CLI Coding Agent 与多 Worktree 的开发者及团队 |
| 项目标识 | `vibex-ai--vibex` |
| 上游仓库 / 官方文档 | [github.com/vibex-ai/vibex](https://github.com/vibex-ai/vibex) · [README.zh-CN.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/README.zh-CN.md) · [docs/](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs) |
| 研究依据 | `main` 分支固定 commit `72d9bbbe2b0b3080a4aab71970c7ef0d5269e729`（2026-12-04 10:01 +0800，`v0.1.13` 发布后提交）；GitHub 元数据查询日期 2026-12-04 |
| 源码快照链接 | [vibex-ai/vibex@72d9bbbe](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729) |
| 研究日期 | 2026-12-04 |
| 研究深度 | 标准研究（全仓源码核对 + 文档审计，无本机构建与运行时实测） |
| 研究问题 | Vibex 的完整功能模块体系是什么？如何以单权威 Rust 运行时统一多端、33+ ACP Agent、视觉反馈与本地模型网关？架构取舍、采用边界与可借鉴设计有哪些？ |
| 范围 | 整个 Rust workspace（5 个 `apps/` + 36 个 `crates/`）与 `docs/` 规范文档 |
| 许可证依据 | **GNU AGPL-3.0-or-later**（源码核对：[LICENSE](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/LICENSE)、[Cargo.toml#L50](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/Cargo.toml#L50)、[package.json#L4](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/package.json#L4)） |

---

## 2. 主要问题与项目价值

| 用户 / 场景 | 具体问题 | 常见解决方式 | Vibex 的解决方式 | 价值及边界 |
| --- | --- | --- | --- | --- |
| 多 Coding Agent 并行开发 | Claude Code、Codex、OpenCode 等各自独立运行在终端里，会话历史、Diff、Git Worktree 与审批流割裂 | 开多个 tmux/iTerm 标签页手动切 Worktree 和复制粘贴 | 基于 ACP 协议将 33+ Agent 接入统一时间线与会话级托管 Worktree，所有状态归口单 SQLite 库 | 统一工作台与多 Agent 协作视图；但深度依赖各上游 ACP Adapter 的协议兼容下限 |
| 终端 Agent “盲写”无法看 UI/设备 | 终端 Agent 改完前端或移动端代码后无法自行验证，需要人手动打开浏览器、截图、复制报错 | 手工截图贴给 Agent，或为每个 Agent 单独配置 Playwright MCP | 内置 `vibex-browser`(CDP)、`vibex-computer`(Cua) 与 `vibex-phone`(Android 虚拟屏) 三个 Loopback MCP，人看画面、Agent 读 AXTree | 闭环完成“改代码 → 看界面/控手机 → 修 Bug”；但需本机 Chromium、系统辅助权限或 Android Shizuku |
| 跨端接管与外出审批 | 长时间任务需要离开电脑时监控进度、审批敏感命令，或操作远程 Linux/WSL 开发机 | SSH + tmux，或依赖云端托管 IDE 同步状态 | 单权威运行时 + Remote Protocol v2（直连/Tailnet/自托管 E2EE Relay）+ Mobile 原生端 + Telegram/飞书审批卡 + SSH/WSL 自动下发 `vibex-server` | 手机、TUI、IM、桌面看到完全一致的状态且端到端加密；但离线手机无法本地跑 Agent，SSH/WSL 运行时暂不支持手机直连 |
| 多模型 Provider 配置混乱且污染宿主环境 | 不同 Agent 使用不同协议（Anthropic / OpenAI / Gemini）与配置文件，切换 Key/渠道要改 `~/.claude` 等文件并重启 | 手写 LiteLLM/OneAPI 代理或手动改环境变量 | 内置本地 4 协议 `ModelGateway`（同协议透传、跨协议 IR 翻译、7 种路由策略与故障转移）+ 作用域注入，不修改宿主配置 | 切路由与故障转移无需重启 Agent 进程；但明确不含成本/配额/预算计费管理 |

---

## 3. 功能模块全景

Vibex 的产品功能按 **12 个功能域**组织，前端全部采用原生渲染（Desktop GPUI、Mobile Native Shell `nsh`、TUI `ratatui`，明确不提供 WebUI/PWA），所有域最终收口到 `DesktopRuntime` 单权威运行时与 `BackendFacade`（9 个领域 Trait）。

| 功能域 | 子模块 | 用户入口 / 交互形态 | 核心机制与状态归属 | 对应源码 / 架构映射 | 边界与限制 |
| --- | --- | --- | --- | --- | --- |
| **1. 多 Agent 会话与 ACP 接入** | ACP 目录与托管安装、多 Agent 并行、原生终端模式、会话克隆、本地历史导入、自动继续 (Auto-continue) | Desktop 首页/侧边栏/Config Center → Agents；TUI `n`/`Ctrl+G`；Mobile/IM/Operator | ACP 协议解耦 Agent 身份与传输；内建 Claude Code/Codex/ZCode/OpenCode + 目录收录 **33 个 ACP Agent**；SQLite `agent_sessions`、`agent_timeline_items`、`agent_message_submissions` | [acp_catalog.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/core/src/acp_catalog.rs) · [agent/manager.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/manager.rs) · [agent-acp/runtime.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent-acp/src/runtime.rs) | 终端模式会话（PTY）不进入 ACP 时间线；部分 Provider 跨重启原生会话 resume 仍在演进（[recovery-matrix.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/operations/recovery-matrix.md#L16-L17)） |
| **2. Agent 团队协作与 Vibex-Use** | 跨 Agent 委派 (Delegation)、任务树/Team 视图、目标控制 (Goal)、会话分组与多窗格编排 | Composer `@` 委派、Task Team 面板、Agent 自主调用委派 MCP | 通过 `AGENT_DELEGATION_MCP_SERVER_ID` 与 `VibexUseService` 统一入口，让主 Agent 跨 Harness 委派子 Agent，人机共享同一权限/幂等/预算规则；SQLite `agent_delegations`、`vibex_use_*` | [vibex_use.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/vibex_use.rs) · [crates/agent/src/delegation](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/delegation) · [delegation.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/core/src/delegation.rs) | 非独立第二调度器，所有执行仍归口 `AgentManager`；跨进程多权威引用仅限签发权威解析 |
| **3. 代码工作台与多模态内容** | 文件树与实时监听、内置代码编辑器、Markdown / PDF (PDFium) / Office / 图片预览与编辑、全局搜索 | Desktop 代码工作台分屏、Mobile Files 页 | `WorkspaceFileService` 做路径规范化与符号链接隔离，`notify` 监听变更，`pdfium-render` 渲染 PDF，`crates/content` 解析 Office；SQLite `projects`、`workspaces`、`workbench_recent_files` | [code_workbench.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/code_workbench.rs) · [pdf_surface.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/pdf_surface.rs) · [crates/fs/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/fs/src/lib.rs) · [crates/content](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/content) | 文件写入带 content revision / CAS 冲突校验；PDF 渲染依赖预置 PDFium 动态库 |
| **4. Git 审阅与并行 Worktree** | Changes / Commits / Diff 审阅、暂存/提交/远程操作、会话级托管 Worktree 创建/合并/冲突处理/归档 | Desktop Git 面板、会话 Worktree 切换器、Mobile Changes/Diff 页 | 每会话可绑定独立 Worktree 隔离并行 Agent 修改，`WorktreeCoordinator` 编排生命周期；SQLite `git_snapshots`、`git_managed_worktrees`、`git_worktree_operations` | [crates/git/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/git/src/lib.rs) · [worktree.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/worktree.rs) · [git_workbench.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-model/src/git_workbench.rs) | 中断的 Worktree 操作自动恢复仍在完善；导入旧会话原位引用原 Worktree |
| **5. 原生 PTY 终端** | 多标签终端、在 PTY 中运行原生 Agent TUI、终端输出监听（自动发现 DevServer origin） | Desktop 终端面板、Mobile Terminal 页、TUI `!` shell 模式 | `portable-pty` + `alacritty_terminal`；单终端 2,000 行环缓冲 / 10MB 原始字节，二进制帧直传不转 UTF-8；SQLite `terminal_sessions` | [crates/terminal](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/terminal) · [terminal_surface.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/terminal_surface.rs) · [terminal_observation.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/terminal_observation.rs) | 权威进程重启后缺失活跃 PTY 的会话自动标 `stale`，不回放丢失输出 |
| **6. 内嵌浏览器与视觉/DOM 反馈** | 本机 Chromium/Chrome/Edge 托管、多标签、CDP 投屏预览、AXTree 快照、Console/Network 诊断、登录态导入 | Desktop Browser 面板；Agent 调用 `vibex-browser` MCP | 双通道分离：人看 `Page.startScreencast` JPEG 纹理，Agent 读 `Accessibility.getFullAXTree` + 诊断日志；Loopback HTTP MCP + per-session Bearer token；敏感域名触发审批卡 | [crates/browser](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/browser) · [desktop-runtime/browser.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/browser.rs) · [browser_surface.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/browser_surface.rs) | 依赖本机已安装 Chrome/Chromium/Edge；仅作工具面板而非 WebUI 壳；空闲 120s 自动回收 |
| **7. 桌面自动化 (Computer Use)** | 跨应用桌面观察与操控（点击/输入/滚动/按键）、紧急停止面板、防循环与防自操作保护 | Desktop Computer Use 面板；Agent 调用 `vibex-computer` MCP（8 工具） | 基于 Cua (`CuaDriverCli`) + 独立 stdio helper 进程；`LoopGuard` 防死循环、`SelfTargetGuard` 防误操 Vibex 自身；未验证多模态透传的 adapter 不发截图 | [crates/computer](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/computer) · [desktop-runtime/computer.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/computer.rs) · [computer_surface.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/computer_surface.rs) | 缺少系统辅助权限或驱动时显式返回 `ComputerUnavailableReason`；未验证动作标 `Unverified` |
| **8. Android 虚拟屏手机控制 (Vibex Phone)** | Android Shizuku 虚拟屏隔离操控、实时流预览、稀疏屏 OCR 融合、人机交接、生物识别强确认、Per-App 策略 | Desktop Phone 面板与时间线手势标记；Android 端无线调试自配对；Agent 调用 `vibex-phone` MCP | Desktop 经 Remote v2 反向 Device RPC (`device.phone.*`) 控制已配对手机，JPEG 经 `phone_screen_frame` 二进制帧回传；配置存 `phone-control-devices.json` | [crates/phone](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/phone) · [desktop-runtime/phone.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/phone.rs) · [mobile/phone_control.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/mobile/src/phone_control.rs) | 仅支持宣告 `android_vscreen.v1` 的 Android 设备（需 Shizuku）；敏感操作强制端侧生物识别确认 |
| **9. 共享 Provider 与本地模型网关** | Provider 配置、ProviderGroup / ModelGroup 路由组、4 协议翻译、7 种路由策略、规则分类器、作用域注入与显式导出 | Desktop Config Center → Providers / Gateway 实时路由看板与账本 | Loopback HTTP 网关统一承接 OpenAI Chat / Responses / Anthropic / Gemini 4 协议，同协议字节透传、跨协议经 Canonical IR 翻译；支持冷却与 prompt-cache 亲和；SQLite + OS Keychain | [crates/model-gateway](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/model-gateway) · [crates/config-switch](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/config-switch) · [model-routing.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/architecture/model-routing.md) | 明确无成本/配额/预算字段；不支持路由组导入导出；Mobile 无路由构建器 |
| **10. 远程连接、SSH/WSL 与 Relay** | 局域网 mDNS / 直连 / Tailnet / 自托管 Relay 配对、标题栏多实例切换、SSH/WSL2 自动下发升级与回滚 `vibex-server` | Settings → Remote instances / 二维码与 9 位配对码；TUI `vibex connect` | `Remote Protocol v2` (`/ws/v2` + `VBX2` 二进制帧)，X25519+HKDF+HMAC 握手 + ChaCha20Poly1305 E2EE；SSH 走 `BatchMode=yes` + `ssh -L` + 签名 manifest 校验 | [crates/remote](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/remote) · [apps/relay-server](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/relay-server) · [ssh_connection](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/ssh_connection) · [protocol-v2.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/remote/protocol-v2.md) | 不支持原生 Windows 远程宿主机（仅 Linux glibc 2.35+ / macOS / WSL2）；SSH/WSL 运行时手机无法直连 |
| **11. IM 通道与 Operator 外部编排** | Telegram / 飞书双向对话与一键审批卡；Operator Access 58 工具（HTTP JSON / Streamable HTTP MCP / Stdio）、Webhook 与审计 | Settings → IM / External Control；`vibex-server im` / `operator` CLI | IM 长轮询/长连接流式编辑消息与审批卡（限流 20/40 msg/min）；Operator 默认关闭，17 细粒度 Scope + 4 预设 + 非回环强制 TLS + SQLite 审计 | [crates/im-channel](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/im-channel) · [crates/operator](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/operator) · [im-channels.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/im-channels.md) · [operator.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/operator.md) | 微信/企微未实现；复杂多字段表单需回桌面填写；单 home 目录仅单运行时持 IM 连接 |
| **12. 扩展市场、自动化与运维** | MCP / Skills 市场安装、Prompts / Hooks 管理、Automation Graphs (DAG)、定时任务、用量统计、备份/诊断/自动更新、主题与 Arena 小游戏 | Config Center、Usage 页、Automation / Scheduled 面板、首页 Guardian 小游戏 | MCP/Skills 按 Agent 矩阵作用域注入；SQLite `automation_graphs`、`scheduled_tasks`、`agent_turn_usage_facts`；签名 manifest 更新 | [automation.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/automation.rs) · [scheduler.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/scheduler.rs) · [crates/app-update](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/app-update) · [apps/desktop/src/arena](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/arena) | 诊断包严格脱敏不含 prompt/代码/密钥；备份恢复面向显式目标目录 |

---

## 4. 核心能力与边界

| 能力 | 实现方式及前提 | 能力边界 | 证据类型 | 证据引用 |
| --- | --- | --- | --- | --- |
| 33+ Coding Agent 统一接入 | 原生提供（基于 ACP 协议，需本机已安装或通过托管安装器拉取对应 CLI/Adapter） | 仅支持 ACP 兼容 Agent 或回退至原生 PTY 终端模式（无结构化时间线） | 源码核对 | [acp_catalog.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/core/src/acp_catalog.rs) |
| 内嵌浏览器 / 桌面 / Android 手机操控 | 原生提供（Loopback HTTP MCP 自动注入，需 Chromium / 辅助功能权限 / Android Shizuku） | 依赖底层 Agent 支持 MCP；未验证图像能力的 adapter 禁发截图，仅提供 AXTree | 源码核对 | [browser/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/browser/src/lib.rs#L12-L19) · [computer/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/computer/src/lib.rs#L10-L29) |
| 本地跨协议模型网关 | 原生提供（支持 OpenAI Chat/Responses、Anthropic、Gemini 四协议互转与 7 策略路由） | 不含费用/配额/预算管理；不支持路由组导入导出；非本地 IANA 时区不评估 | 源码核对 + 官方文档 | [model-gateway/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/model-gateway/src/lib.rs#L3-L20) · [model-routing.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/architecture/model-routing.md#L68-L169) |
| 多端协同与 E2EE 远程访问 | 原生提供（Desktop/TUI/Mobile/Server + 可选自托管 `vibex-relay-server`） | 无 WebUI / PWA；手机端不可离线运行本地 Agent；SSH/WSL 远程实例仅桌面隧道可达 | 源码核对 + 官方文档 | [AGENTS.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/AGENTS.md#L227-L228) · [ssh-runtime.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/remote/ssh-runtime.md#L164-L296) |
| 外部系统编排与 IM 审批 | 配置启用（Telegram/飞书 Bot Token；Operator 需显式签发带 Scope 令牌） | 企业微信/个人微信明确未实现；Operator 跨非回环网络强制 TLS 与 Host 校验 | 源码核对 + 官方文档 | [im-channels.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/im-channels.md) · [operator.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/operator.md) |
| 企业级云端多租户托管 | 明确不支持（定位为单用户/单权威本地或私有服务器运行时） | AGPLv3 协议且单 home 目录单权威锁，不适合直接做多租户 SaaS | 源码核对 + 分析推断 | [desktop-runtime/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/lib.rs#L161-L170) |

---

## 5. 总体架构

详细架构图请查看交互式 HTML 图表：[architecture.html](assets/architecture.html)（已通过 `diagram-design` 结构与几何自检）。下方为 GitHub 可读的 Mermaid 概览：

```mermaid
flowchart LR
  subgraph Clients["多端薄客户端与外部入口"]
    Desktop["Desktop (GPUI)"]
    TUI["TUI (ratatui)"]
    Mobile["Mobile (nsh 原生 + Android 虚拟屏)"]
    IM["IM (Telegram / 飞书)"]
    Op["Operator (58 工具)"]
  end

  subgraph Runtime["单权威运行时 DesktopRuntime (DesktopHomeLock)"]
    Facade["BackendFacade (9 Trait) / RemoteGateway v2"]
    Agent["AgentManager + MessageSubmission + ACP 池 + VibexUse"]
    WB["Git/Worktree · FS/PDF/Office · PTY"]
    GW["ModelGateway (4协议/7策略) · ConfigSwitch"]
    MCP["Loopback HTTP MCP (Browser / Computer / Phone / Delegation)"]
    DB["SQLite vibex.db (127表) · OS Keychain · UI State"]
  end

  subgraph External["外部执行与网络边界"]
    ACP["33+ ACP Agent 子进程"]
    LLM["上游模型端点"]
    Env["Chromium / 桌面 GUI / Android 虚拟屏"]
    Relay["自托管 Relay / SSH / WSL2"]
  end

  Desktop --> Facade
  TUI --> Facade
  Mobile -. "Remote v2 / E2EE" .-> Facade
  IM -. "长连接" .-> Agent
  Op -. "HTTP/MCP" .-> Agent
  Facade --> Agent
  Agent --> WB
  Agent --> GW
  Agent --> MCP
  WB -.-> DB
  GW -.-> DB
  MCP -.-> DB
  Agent --> ACP
  GW --> LLM
  MCP --> Env
  Facade -.-> Relay
```

| 组件 / 层 | 职责 | 接口与依赖 | 关键源码位置 |
| --- | --- | --- | --- |
| 5 个前端/运行入口 (`apps/*`) | 分别承载 GPUI 桌面工作台、`nsh` 原生移动端、`ratatui` TUI、无头 `vibex-server` 与 Axum E2EE 中继 `vibex-relay-server` | 通过 `BackendFacade` 进程内调用或 Remote v2 WebSocket/VBX2 二进制帧通信 | [apps/desktop/src/app.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/app.rs) · [apps/tui/src/seat.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/tui/src/seat.rs) · [apps/relay-server/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/relay-server/src/lib.rs) |
| 契约、状态投影与门面层 | 定义跨端 DTO、ACP 目录、Remote v2 线协议、UI 状态机与 9 个领域后端 Trait（`NativeBackend` / `WebRemoteBackend`） | 无 UI 框架依赖，供 5 个 `apps/` 与测试共享 | [crates/core/src/remote_v2.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/core/src/remote_v2.rs) · [crates/desktop-model/src/ui_state.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-model/src/ui_state.rs) · [crates/vibex-backend/src/facade.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/vibex-backend/src/facade.rs#L9-L20) |
| Agent 与 ACP 编排层 | 管理会话生命周期、SQLite 幂等提交队列、ACP 子进程池、会话附着围栏、事件归一化、委派、Automation DAG 与定时任务 | 依赖 `db`、`config-switch`、stdio 子进程与 broadcast 事件总线 | [crates/agent/src/manager.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/manager.rs) · [crates/agent/src/message_submission.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/message_submission.rs) · [crates/agent-acp/src/runtime.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent-acp/src/runtime.rs) |
| 内置 MCP 与本地网关层 | 提供 Browser (CDP)、Computer (Cua)、Phone (反向 Device RPC) 三类受控环境工具，以及 4 协议 `ModelGateway` 与作用域配置投影 | Loopback HTTP (`/mcp` & Model Gateway) + stdio 转发 + OS Keychain | [crates/browser/src/mcp.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/browser/src/mcp.rs) · [crates/computer/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/computer/src/lib.rs) · [crates/model-gateway/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/model-gateway/src/lib.rs) |
| 运行时组合根与存储层 | `DesktopRuntime` 装配所有子系统，以 `DesktopHomeLock` 保证单权威；持久化至 SQLite `vibex.db`（46 迁移 / 127 表）与渠道隔离配置目录 | SQLite、文件系统、OS Keychain / 0600 密钥文件 | [crates/desktop-runtime/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/lib.rs#L161-L170) · [crates/db](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/db) |

**部署形态与数据归属**：支持单机桌面一体运行、无头服务器常驻（Docker / Linux / macOS / WSL2 + 可选自托管 `vibex-relay-server`）以及 TUI 动态抢占 Authority Seat。所有业务状态、时间线、提交队列、路由与审计均保存在本地 `<VIBEX_HOME>/vibex.db`，Relay 节点纯内存转发密文帧不做持久化。

---

## 6. 核心流程与关键概念

交互式流程图请查看：[core-flow.html](assets/core-flow.html)（含主执行路径及最新 commit `72d9bbbe` 的中断与跨重启防误续跑链路）。

```mermaid
sequenceDiagram
  participant UI as Desktop / TUI / Mobile
  participant Queue as MessageSubmissionCoordinator
  participant ACP as AcpRuntimeClient
  participant Bot as ACP Agent 子进程
  participant Bus as Loopback MCP / ModelGateway
  participant DB as SQLite vibex.db

  UI->>Queue: submit_composer -> send_message
  Queue->>DB: 事务入队 + idempotency_key 去重
  Queue->>ACP: dispatch_message -> send_turn
  ACP->>ACP: 核对 binding_id 与 prompt 互斥围栏
  ACP->>Bot: session/prompt (stdio JSON-RPC)
  Bot->>Bus: 调用 vibex-browser/computer/phone 或发模型请求
  Bus-->>Bot: 返回 AXTree / 审批结果 / 透传或 IR 翻译响应
  Bot-->>ACP: 流式事件
  ACP->>DB: timeline_writer 顺序追加 agent_timeline_items
  ACP-->>UI: broadcast 推送至多端与 IM
```

### 代表性端到端路径追踪（源码核对）

1. **任务提交与幂等入队**：用户从桌面 Composer 提交，经 `VibexWorkbench::submit_composer`（[app.rs#L40564](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/app.rs#L40564)）→ `dispatch_composer_message`（[app.rs#L41189-L41235](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/app.rs#L41189-L41235)）判断是否入本地队列；放行后经 `AgentManager::send_message`（[manager.rs#L3543-L3563](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/manager.rs#L3543-L3563)）交由 `MessageSubmissionCoordinator::submit`（[message_submission.rs#L366-L372](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/message_submission.rs#L366-L372)）在单一 SQLite 事务内落库并通过 `message_idempotency_key` 防重放。
2. **ACP 围栏派发与工具/模型闭环**：调度器回调 `AgentManager` 后，进入 `AcpRuntimeClient::send_turn`（[runtime.rs#L21252-L21308](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent-acp/src/runtime.rs#L21252-L21308)），持有会话操作锁并校验 `binding_id`、`activation_generation` 与 `effective_model`，随后获取 prompt 互斥围栏向子进程发送 `session/prompt`。执行期间，Agent 调用本地 MCP 工具（如 `BrowserMcpHandler::handle_message`，[browser/src/mcp.rs#L144](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/browser/src/mcp.rs#L144) 或 `RemotePhoneDriver::rpc`，[desktop-runtime/src/phone.rs#L78-L130](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/phone.rs#L78-L130)）与 `ModelGateway`；事件经归一化后由共享 `timeline_writer` 顺序写入 SQLite 并多端广播。
3. **显式中断、防僵死剥离与跨重启防误续跑（commit `72d9bbbe`）**：点击停止触发 `interrupt_session_with_queue_behavior`（[app.rs#L46230-L46305](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/desktop/src/app.rs#L46230-L46305)），一方面将 `session_id` 持久化写入 `SessionUiState::auto_continue_stopped_session_ids`（[ui_state.rs#L1762-L1773](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-model/src/ui_state.rs#L1762-L1773)），防止重启后自动续跑误重启被手动叫停的轮次；另一方面向下调用 `AgentManager::interrupt`（[manager.rs#L6330-L6395](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent/src/manager.rs#L6330-L6395)）和 `AcpRuntimeClient::interrupt`（[runtime.rs#L21788-L21837](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent-acp/src/runtime.rs#L21788-L21837)）发送 `session/cancel`，若底层 adapter 超时不响应则执行 `detach_attachment` 强剥离进程，避免后续轮次卡死。

| 核心概念 / 抽象 | 含义 | 在流程中的作用 | 源码 / 资料依据 |
| --- | --- | --- | --- |
| `DesktopRuntime` & `DesktopHomeLock` | 持有所有业务服务与本地文件排他锁的唯一权威进程 | 保证同一 `<VIBEX_HOME>` 不发生双写和状态脑裂，TUI/Server/Desktop 互斥争抢权威席位 | [desktop-runtime/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/lib.rs#L161-L170) · [apps/tui/src/seat.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/apps/tui/src/seat.rs#L1-L18) |
| `BackendFacade` (9 Trait) | 隔离前端与权威运行时的抽象门面 | Desktop 进程内直调 `NativeBackend`，远程/移动端无缝切换 `WebRemoteBackend` | [vibex-backend/src/facade.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/vibex-backend/src/facade.rs#L9-L20) |
| `AcpRuntimeClient` 围栏 | 结合 `binding_id`、`activation_generation` 与 `acquire_prompt` 的会话并发控制 | 防止切换模型/Agent 时的竞态，并在取消超时时安全剥离僵死子进程 | [agent-acp/src/runtime.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/agent-acp/src/runtime.rs#L21252-L21308) |
| `Remote Protocol v2` + 反向 Device RPC | `/ws/v2` E2EE 控制通道 + `VBX2` 二进制帧，支持服务器反向调用设备 RPC | 同时支撑移动端远程控桌面和桌面 Agent 反向操控 Android 虚拟屏 | [protocol-v2.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/remote/protocol-v2.md#L1-L100) |

---

## 7. 关键设计与取舍

| 设计 | 实现及证据 | 带来的收益 | 代价 / 限制 | 成立条件 |
| --- | --- | --- | --- | --- |
| **单权威运行时 + 薄多端客户端** | `DesktopRuntime` 排他持锁，Mobile/TUI/IM/Operator 全部作为对等薄客户端接入（[desktop-runtime/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/desktop-runtime/src/lib.rs)） | 彻底消灭多端同步冲突；新增客户端无需重写 Agent/Git/权限逻辑 | 强依赖一台在线权威主机，移动端无法脱离主机离线运行 | 开发者拥有常开开发机或可部署 `vibex-server` 的 Linux/macOS 服务器 |
| **MCP 作为所有内置能力总线** | Browser/Computer/Phone/Delegation 全部封装为带 per-session token 的 Loopback HTTP MCP（[browser/src/mcp.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/browser/src/mcp.rs)） | 任何新接入的 ACP Agent 自动获得浏览器、桌面、手机与团队委派能力，权限与审批收口在运行时 | 要求底层 Agent 支持 MCP；工具调用需经过本地 JSON-RPC 往返 | 所选 Coding Agent 兼容 MCP 标准 |
| **全端弃 Web 壳，纯 Rust 原生 UI** | Desktop 用 `gpui-fast`，Mobile 用 `nsh` 驱动 UIKit/Android，TUI 用 `ratatui`，共享 `tokens.json`（[Cargo.toml](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/Cargo.toml#L120-L138)） | 内存与渲染延迟显著低于 Electron，高帧率渲染屏幕纹理流畅 | 工具链与编译门槛极高（Rust 1.100.0 + Vulkan + 原生 SDK），外部社区贡献门槛高；`apps/desktop/src/app.rs` 单文件膨胀至 ~15.4 万行 | 追求极致原生桌面性能，且不依赖海量前端 Web 生态插件 |
| **人机双通道视觉与无障碍隔离** | 人类看 Screencast/桌面 JPEG 纹理，Agent 读 AXTree 与日志，未验证多模态 adapter 拒发截图（[computer/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/computer/src/lib.rs#L10-L19)） | 大幅节省视觉 Token 并减少坐标幻觉，同时人类可全程监看与紧急急停 | 依赖目标界面无障碍树质量（Canvas/游戏/自绘界面需辅以 OCR） | 主要面向 Web 应用、常规桌面软件与可获取 AXTree/OCR 的 Android 应用 |
| **本地 4 协议模型网关 + 作用域注入** | `ModelGateway` 屏蔽 OpenAI/Anthropic/Gemini 协议差异，路由状态不进进程指纹（[model-gateway/src/lib.rs](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/crates/model-gateway/src/lib.rs#L19-L20)） | 切路由、跨协议调用、故障转移不重启 Agent 也不污染 `~/.claude` 等宿主配置 | 需长期跟进各模型上游 API 方言与 ACP Adapter 版本兼容下限 | 需要混用多家模型 API 或希望多 Agent 共享统一故障转移策略 |

---

## 8. 适用与不适用场景

| 场景 / 需求 | 适配判断 | 理由与证据 | 前提 / 需补齐的能力 |
| --- | --- | --- | --- |
| 极客开发者 / 重度多 Agent 用户（本地 Linux/macOS） | **适合** | 原生 GPUI 性能高、33+ ACP Agent 统一接入、内置浏览器/桌面/Android 虚拟屏闭环与本地模型网关全齐备 | 接受 `0.1.x` 迭代期与 macOS/Windows 未签名安装包 |
| 需要手机/飞书/Telegram 随时监控与审批的远程研发 | **适合** | Remote v2 E2EE + 自托管 Relay + 原生 Mobile + 飞书/Telegram 审批卡原生打通 | 需常开主机运行桌面端或 `vibex-server` |
| 商业闭源二次开发或对外提供托管 SaaS | **不适合** | 仓库采用 **GNU AGPL-3.0-or-later**，网络交互式修改须开源，且单权威锁不面向多租户 | 若商业集成需联系上游获取商业授权，或仅借鉴架构思路自研 |
| 需要企业级权限治理、成本预算管控或微信/企微集成的团队 | **有条件适合 / 暂不适合** | `ModelGateway` 明确不含成本/配额/预算字段，企业微信与个人微信尚未实现 | 需在外部代理层补齐计费审计，或接受飞书/Telegram 渠道 |
| 强依赖 VS Code 庞大插件生态的重度手工编码场景 | **不适合** | 内置代码编辑器面向审阅与轻编辑，明确不做全功能 IDE 或 WebUI | 与 VS Code / Cursor 配合使用，Vibex 专注 Agent 编排与审阅 |

---

## 9. 优点、局限与成熟度

| 优点 / 局限 | 具体事实及证据 | 适用条件 | 对采用的影响 |
| --- | --- | --- | --- |
| **优点：架构边界极其清晰且工程约束严格** | 41 个 Rust workspace 成员分层清晰，文档与代码强同步，内建 8 个 CI Workflow、16+ `pnpm smoke:*` 脚本与性能门禁（[release-gates.json](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/performance/release-gates.json)） | 适合作为多 Agent 工作台架构参考范本 | 长期演进质量有底线保障，不易腐化 |
| **优点：视觉与设备闭环能力在同类开源项目中非常独特** | 同时内置 Browser(CDP)、Computer Use(Cua)、Android Shizuku 虚拟屏三套受控 MCP，并配齐人机双通道与生物识别强确认 | 前端、桌面与 Android 端到端自动化研发 | 显著拉开与纯终端/纯 Worktree 编排器的能力代差 |
| **局限：单核心作者主导（Bus Factor 极低）** | 截至 2026-12-04，3,292 次提交中 `peatboy` 占 3,327 次（几乎全部），GitHub 351 Stars / 41 Forks / 5 Issues / 0 PRs | 关注社区生态与长期维护连续性的团队 | 一旦核心作者放缓投入，社区接手纯 Rust GPUI 代码库（含 15.4 万行 `app.rs`）的难度极大 |
| **局限：AGPLv3 协议与早期发布成熟度** | 版本仍处 `v0.1.13`（创建仅 4 个月），macOS/Windows 未签名、移动应用未上架商店、SSH/WSL 远程运行时为 Beta、部分重启恢复路径待补齐（[recovery-matrix.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/operations/recovery-matrix.md)） | 企业正式采购或大规模推广 | 现阶段更适合个人试用与技术团队小范围验证，不宜直接作为全员强制标准工具 |

**维护与社区信号（查询日期：2026-12-04）**：GitHub 351 Stars、41 Forks、5 Issues、0 Open PRs；创建于 2026-07-30，4 个月内累计 3,292 commits、24 个 tags，最近发版 `v0.1.13`（2026-12-03），日均提交 ~26 次，迭代极快但生态尚处极早期。

---

## 10. 上手路径与验证情况

### 最小上手路径（官方说明，未在本机执行）

1. **安装桌面版**：从 [GitHub Releases](https://github.com/vibex-ai/vibex/releases) 下载对应平台安装包（Linux deb/rpm/AppImage/AUR/Nix，macOS dmg 需手动解除隔离，Windows NSIS），或拉取无头镜像 `ghcr.io/vibex-ai/vibex-server`。
2. **接入 Coding Agent**：打开 Config Center → Agents，自动检测本机已安装的 Claude Code / Codex / OpenCode，或通过托管安装器接入 33+ ACP Agent。
3. **配置共享模型与工作区**：在 Config Center → Providers 配置 API Key（或使用 Agent 原生订阅），添加本地 Git 仓库并开启会话级 Worktree。
4. **源码构建前提（官方说明）**：需 Rust `1.100.0`（2024 edition）、Node 22、`pnpm@11.3.0` 及平台图形/PDFium 依赖。

### 验证记录

| 问题 / 假设 | 方法与环境 | 输入 / 配置 | 实际结果 | 支持的结论与限制 | 产物 / 证据 |
| --- | --- | --- | --- | --- | --- |
| 全仓模块、ACP 编排、中断修复与 MCP 工具链路核对 | 本地只读源码审计（commit `72d9bbbe`） | 核对 5 个 `apps/`、36 个 `crates/`、`docs/` 与 Git 历史 | 完成 12 大功能域与 2 条核心端到端源码路径定位 | 可证实架构设计、协议契约、状态持久化与边界；**不能证明**实际编译通过、运行时稳定性或真实模型/设备实测表现 | 本报告第 3–6 节永久源码链接 |
| GitHub 维护信号与发版状态 | `gh repo view vibex-ai/vibex`（2026-12-04） | 公开仓库元数据 | 获取 Stars (351)、License (AGPLv3)、Latest Release (`v0.1.13`) | 反映 2026-12-04 当日实时维护状态 | 本报告第 1、9 节 |
| 架构图与流程图结构/几何检查 | `diagram-design` `self_check.py` & `verify_geometry.py` | `assets/architecture.html`、`assets/core-flow.html` | 全部通过（`OK`，0 finding） | 确认文字不溢出、连线不重叠、边界清晰；不替代源码事实核验 | [architecture.html](assets/architecture.html) · [core-flow.html](assets/core-flow.html) |

---

## 11. 研究结论与可借鉴点

- **本次建议**：**高度值得深入借鉴其架构设计，个人/小团队可试用，企业级规模化采用建议继续观察**。Vibex 在工程架构上的完成度远超其 351 Stars 的早期体量，是目前开源多 Agent 工作台中少数把“单权威运行时 + 跨端原生 + 视觉/设备 MCP 闭环 + 本地跨协议模型网关”四件事同时做透的项目。
- **采用条件**：接受 AGPLv3 协议、未签名客户端与单作者维护风险，且日常工作流以多 ACP Coding Agent 协作为核心。
- **可借鉴设计**：
  1. **内置能力全走 Loopback MCP + Per-Session Capability Token**：自研 Agent 平台时，不要为每个底层模型/Agent 写私有工具桥接，统一暴露本地受控 MCP 并在运行时侧拦截审批卡。
  2. **人机双通道视觉隔离**：给人看高帧率编码纹理、给 Agent 读结构化 AXTree + Console/Network 诊断日志，兼顾可观测性、安全急停与低 Token 成本。
  3. **SQLite 事务幂等队列 + ACP 围栏 + 超时强制剥离**：解决长任务中断僵死、重启后误续跑、模型切换竞态的工程范式可直接复用到任何持久 Agent 运行时。
  4. **不污染宿主配置的作用域注入 + 跨协议本地网关**：在多 Agent 共存环境中避免破坏用户原有 CLI 配置。
- **关键未决问题**：真实工作负载下 GPUI 桌面端与 `vibex-server` 的内存/CPU 实测表现；33 个 ACP Agent 目录中除头部（Claude Code / Codex / OpenCode）外其余 Adapter 的实际可用率；作者未来的社区化与商业化/签名分发规划。
- **反例与推荐边界**：若团队需要 MIT 宽松协议做二次开发、需要成熟庞大的社区生态与即时可用签名包、或强依赖多 Agent 并行 Worktree 与 PR/Issue 研发流，应优先对比 **Orca (`stablyai/orca`)**。

---

## 参考资料与相关产物

- 官方仓库：[vibex-ai/vibex](https://github.com/vibex-ai/vibex)（固定快照：[72d9bbbe](https://github.com/vibex-ai/vibex/tree/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729)）
- 官方核心架构文档：[ui-boundary.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/architecture/ui-boundary.md) · [model-routing.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/architecture/model-routing.md) · [protocol-v2.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/remote/protocol-v2.md) · [recovery-matrix.md](https://github.com/vibex-ai/vibex/blob/72d9bbbe2b0b3080a4aab71970c7ef0d5269e729/docs/operations/recovery-matrix.md)
- 本报告图表：[总体架构图](assets/architecture.html) · [核心执行与中断恢复流程图](assets/core-flow.html)
- 关联项目研究：[Orca (`stablyai/orca`) 研究报告](../stablyai--orca/README.md)
