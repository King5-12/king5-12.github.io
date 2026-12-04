---
title: "Alembic 研究报告"
pubDatetime: 2026-12-01T19:07:58+08:00
description: "可以把 Alembic 理解成“数据库表结构的 Git”：当业务代码新增字段或拆分表时，不再手工连到线上敲 SQL，而是把每次表结构变更写成可代码审查的 Python 迁移脚本，按版本先后依赖执行，并在数据库里记下当前走到哪一步。对使用 Python、SQLAlchemy 和关系型数据库的后端团队来"
tags: ["research"]
---

# Alembic 研究报告

## 结论摘要

可以把 Alembic 理解成“数据库表结构的 Git”：当业务代码新增字段或拆分表时，不再手工连到线上敲 SQL，而是把每次表结构变更写成可代码审查的 Python 迁移脚本，按版本先后依赖执行，并在数据库里记下当前走到哪一步。对使用 Python、SQLAlchemy 和关系型数据库的后端团队来说，它适合作为 schema 演进的基础组件。[E01](evidence.md#e01)、[E04](evidence.md#e04)

它最实用的设计是把“连库策略、执行顺序、具体建表语句”拆成三层：项目自己的 `env.py` 管数据库连接和过滤规则，版本依赖图（Revision DAG）管多分支下的执行顺序，Operation 与数据库方言层负责翻译成目标库的 DDL。比如你改了模型后运行自动生成，Alembic 会先对比数据库与模型产出一棵中间操作树，再渲染成候选脚本，方便人工核对或用插件统一改写，而不是直接修改数据库。[E03–E08](evidence.md#e03)、[E12–E13](evidence.md#e12)

落地时有三个常见误区必须提前划清：第一，自动生成看不懂业务意图，比如把字段 `name` 改成 `full_name` 时，它会生成“先删旧列再加新列”而不是重命名；第二，`downgrade` 只按脚本执行逆向建表动作，删掉的列数据不会自动找回；第三，版本号停在最新 head 不等于真实表结构一定正确。无停机发布、大表数据回填以及多实例防并发迁移，仍需配合发布流程补齐。[E09](evidence.md#e09)、[E14](evidence.md#e14)、[E17](evidence.md#e17)、[E19](evidence.md#e19)、[E23](evidence.md#e23)

本次完成标准研究，固定 Alembic **1.20.0**，核对 44 个直接实现、调用者、文档和测试文件，并完成 10 项隔离的 SQLite 行为验证。它们验证了上述关键边界；PostgreSQL/MySQL、并发、大表性能和生产可回滚性尚未实测。[验证记录](validation.md)、[源码证据](evidence.md)

## 1. 项目定位与资料卡

| 项目 | 内容 |
| --- | --- |
| 一句话定位 | 面向 Python / SQLAlchemy 开发者的数据库 schema 版本与迁移执行工具 |
| 项目标识 | `sqlalchemy--alembic` |
| 上游仓库 | [sqlalchemy/alembic](https://github.com/sqlalchemy/alembic) |
| 官方文档 | [官方站](https://alembic.sqlalchemy.org/en/latest/)；实现结论采用同版本 [docs/build](https://github.com/sqlalchemy/alembic/tree/db53474a48914b6b228ca85d4f9cd160c2821cd5/docs/build) |
| 研究依据 | `rel_1_20_0`；完整 commit `db53474a48914b6b228ca85d4f9cd160c2821cd5` |
| 源码快照 | [固定源码树](https://github.com/sqlalchemy/alembic/tree/db53474a48914b6b228ca85d4f9cd160c2821cd5)；本地独立目录 `projects/sqlalchemy--alembic/` |
| 发布与文档版本 | 1.20.0，changelog 发布日期 2026-09-11；本快照内 README、模板、API 和 cookbook |
| 研究日期 / 深度 | 2026-10-12 / 标准研究，附有限本地行为验证 |
| 研究问题 | 定位、自动生成与执行链、分支与状态、失败和回滚边界、扩展设计、采用条件 |
| 范围 | 开源 CLI / Python API、迁移环境、版本图、操作树、方言适配及模板；不包括业务项目的部署配置 |
| 运行前提 | Python ≥3.10，SQLAlchemy ≥2.0，Mako、typing-extensions；数据库驱动按目标配置 |
| 许可证 | 固定版本 [LICENSE](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/LICENSE) 为 MIT；依赖有各自许可证 |

1.20.0 已移除 SQLAlchemy 1.4 支持；旧项目不能仅更新 Alembic 后假定原环境兼容。查询时官方文档标题及首个 GitHub tag 均为 1.20.0；本次没有据此断言 PyPI 的最新发行状态。[E01](evidence.md#e01)、[上游查询快照](upstream-snapshot.json)

## 2. 主要问题与项目价值

| 用户 / 场景 | 具体问题与常见做法 | Alembic 的解决方式 | 价值及边界 |
| --- | --- | --- | --- |
| 迭代中的业务后端 | 修改模型后，已有数据库需要增量变更；只执行 `metadata.create_all()` 不能表达完整变更历史 | 持久保存 upgrade / downgrade 脚本与依赖，按数据库当前位置执行 | 变更进入代码审查和版本管理；迁移内容仍需开发者负责 |
| 多名开发者协作 | 两条功能分支从相同 schema 向前演进 | Revision DAG、多个 heads、merge revision | 允许版本分支共存；merge 不自动解决 DDL 或业务冲突 |
| 使用 SQLAlchemy 模型的团队 | 手工编写重复的增列、改类型、索引变更容易遗漏 | 比较 metadata 与数据库反射结果，生成候选操作 | 降低起草成本；无法完整推断意图与数据转换 |
| 由 DBA 执行变更的环境 | 应用开发者需要提供 SQL，而非直接连接目标数据库 | 同一迁移函数经 `--sql` 编译输出 | 支持交付可审查 SQL；脚本必须适配离线模式 |
| SQLite 应用 | 一部分结构修改需要重建整表 | batch 的 move-and-copy | 把多步复制流程集中实现；需核对数据、约束、索引及复制成本 |

上述价值由 [E03–E09](evidence.md#e03)、[E15–E16](evidence.md#e15) 支撑。“节省多少时间”“适合多大数据量”没有测量，不作量化判断。

## 3. 核心能力与边界

| 能力 | 实现方式与前提 | 边界 | 证据 |
| --- | --- | --- | --- |
| upgrade / downgrade / 历史导航 | 原生命令及 Python API；配置迁移目录和连接 | 运行开发者脚本；不会自动补齐安全的数据逆变换 | 源码 + V01、V03：[E04](evidence.md#e04) |
| 自动生成候选迁移 | 原生 comparator；完整导入 metadata，连接数据库，数据库版本处于脚本 heads | 重命名表现为增删；检测范围受方言、反射和配置影响 | 源码 + V01、V02、V06：[E08–E10](evidence.md#e08) |
| 类型与 server default 比较 | 类型默认比较；server default 默认关闭，可配置函数 | 自定义类型、默认表达式不保证普遍等价识别 | 源码 / 官方说明：[E10](evidence.md#e10) |
| CHECK 约束比较 | 内置可选插件；显式启用 `alembic.ext.checkconstraint_byname` | 默认关闭；仅命名约束增删，同名表达式变化不检测 | 源码 + V08：[E11](evidence.md#e11) |
| 分支、merge、多个 bases、依赖 | 原生 Revision DAG 与分支标记 | `head` 在多头时有歧义；分支不等于并行执行；merge 不处理业务语义 | 源码 + V04：[E05–E06](evidence.md#e05) |
| 事务式 DDL | 方言能力 + `env.py` 的事务配置 | 数据库、驱动、autocommit 或特殊 DDL 可打破整体原子性 | 源码 + V10：[E14](evidence.md#e14) |
| SQLite batch | 原生，显式 `batch_alter_table`；生成时可配置 `render_as_batch=True` | 重建可能复制整表；约束需要命名/补充；删除的数据不会自动恢复 | 源码 + V03：[E15](evidence.md#e15) |
| 离线 SQL | 原生 `--sql`，有确定的起止 revision 和方言 | 自动生成不能离线反射；查询依赖及 batch 反射须改写 | 源码 + V09：[E16](evidence.md#e16) |
| CI 中检查模型漂移 | 原生 `alembic check`，需要与 metadata 关联的数据库 | 继承自动生成的全部盲区；失败也可能表示有迁移尚未应用 | 源码 + V02：[E17](evidence.md#e17) |
| 检查版本到达 heads | 原生 `current --check-heads` | 只比较 revision 集合，不验证业务 schema、数据或文件完整性 | 源码 + V05：[E06](evidence.md#e06)、[E17](evidence.md#e17) |
| async 连接 / 多数据库 | 官方模板与自定义 `env.py` | async 使用同步迁移桥接；多数据库原子性需额外条件 | 源码核对，未运行：[E18](evidence.md#e18)、[E22](evidence.md#e22) |
| 自定义 operation、比较器和脚本变换 | 原生注册接口、插件、Rewriter、模板和 hooks | 团队维护扩展与版本兼容；扩展检测不等于自带所有对象支持 | 源码核对：[E07](evidence.md#e07)、[E12–E13](evidence.md#e12) |

数据库视图、触发器、存储过程、完整 sequence/独立约束变更等，不应默认视为已覆盖；本次检索原生 comparator 和同版本自动生成文档，未对第三方扩展做全面验证。可以手写 SQL / operation 或接入扩展，但这是额外实现与验证成本。[E10](evidence.md#e10)、[E12](evidence.md#e12)

## 4. 总体架构

[迁移执行架构图](assets/architecture.html)采用共享 `diagram-design` 的现有 default profile，文档宽幅 `1280 × 720`。它表达执行组件、项目版本文件和数据库/SQL 输出边界；自动生成另见第 5 节。下图保留 GitHub 可读概览。

```mermaid
flowchart LR
  Entry[CLI / Python API] --> Command[command + Config]
  subgraph Alembic[Alembic 执行组件]
    Command --> Scripts[ScriptDirectory / RevisionMap]
    Command --> Env[EnvironmentContext + 项目 env.py]
    Env --> Runtime[MigrationContext]
    Scripts -->|版本规划回调| Runtime
    Runtime -->|执行 revision 函数| Ops[Operations / DDL impl]
  end
  Files[应用版本文件 versions/*.py] --> Scripts
  Models[应用 SQLAlchemy metadata] --> Env
  Ops --> SQLA[SQLAlchemy / DBAPI]
  Runtime -->|读写 heads| SQLA
  SQLA --> DB[数据库 schema + alembic_version]
  Ops -->|offline| SQL[SQL 输出缓冲区 / 文件]
```

| 组件 / 层 | 职责 | 状态与依赖 | 关键实现 |
| --- | --- | --- | --- |
| Config、CommandLine、command | 解析 ini/TOML、命令参数，选择生成/执行/状态命令 | 命令期间的配置；可传 `attributes` | [E02](evidence.md#e02) |
| 项目 `env.py`、EnvironmentContext | 接入应用模型、连接、过滤、事务和 hooks | 由业务仓库维护；本质是可执行 Python | [E03](evidence.md#e03) |
| ScriptDirectory、Script、RevisionMap | 发现版本文件、加载 revision 标记、解析 DAG 与执行范围 | 版本图来自应用目录；运行时构建于内存 | [E05](evidence.md#e05) |
| MigrationContext、HeadMaintainer | 读取当前位置、调用规划回调、执行步骤、维护 heads | SQLAlchemy connection 与数据库版本表 | [E04](evidence.md#e04)、[E06](evidence.md#e06) |
| AutogenContext、RevisionContext | 反射/比较、构造操作树、调用审查 hooks、渲染脚本 | 当前数据库与目标 metadata；候选 IR | [E08](evidence.md#e08)、[E13](evidence.md#e13) |
| Operations、MigrateOperation | 提供 `op.*` DSL，表示并分派结构变更 | 同一操作可渲染代码、执行或生成 SQL | [E07](evidence.md#e07) |
| DDL impl、SQLAlchemy、DBAPI | 处理目标数据库语法与特殊规则，执行/编译 DDL | 方言、驱动与真实连接；offline 则使用输出缓冲区 | [E07](evidence.md#e07)、[E14](evidence.md#e14) |

部署形态是命令/库调用，无需 Alembic 独立常驻服务。迁移文件与 `env.py` 存在应用仓库；`alembic_version` 位于目标数据库；操作树、图与运行上下文位于当前 Python 进程。数据库账号、发布锁、执行时机和应用兼容策略由集成方提供。[E03](evidence.md#e03)、[E06](evidence.md#e06)、[E23](evidence.md#e23)

## 5. 核心流程与关键概念

[查看核心执行流程图](assets/core-flow.html)。图中并列展示“从模型变化生成候选脚本并人工审查（Path A）”与“另行发起 upgrade 按版本图执行 DDL 并推进 heads（Path B）”两条核心路径及交接边界。

### 路径 A：从模型变化生成候选脚本

```mermaid
flowchart LR
  A[revision --autogenerate] --> B[执行 env.py 并配置 metadata / 连接]
  B --> C{数据库 revisions 等于脚本 heads?}
  C -->|否| X[拒绝生成: database not up to date]
  C -->|是| D[Inspector 反射 + comparator 比较]
  D --> E[UpgradeOps / DowngradeOps 操作树]
  E --> F[process_revision_directives / Rewriter]
  F --> G[Mako 渲染 versions/*.py]
  G --> H[人工核对与修改]
  H --> I[另行 upgrade 执行]
```

输入是数据库当前 schema 与应用 `target_metadata`，不是两份模型文件。模型未完整导入、连接指错数据库或 metadata 未覆盖共享库全部表，都可能改变候选结果。名称差异直接变成增删集合；它没有足够业务信息判断“新旧字段其实是重命名”。[E08–E10](evidence.md#e08)

本次将 `person.name` 改为 `person.full_name`，得到 `AddColumnOp + DropColumnOp`，没有得到 rename；共享数据库中 metadata 未包含的 `shared_external` 表则产生 `DropTableOp`，加表范围过滤后不再出现。审查应落到具体 operation，确认数据迁移顺序与对象归属。[V06、V07](validation.md#behavior-checks)

生成过程不执行候选的业务 DDL；默认环境在空数据库上可能初始化版本表，`env.py` 也可以包含自身逻辑。因此不把 `revision --autogenerate` 或 `check` 一概描述为纯只读操作。[E03](evidence.md#e03)、[E06](evidence.md#e06)、[V01](validation.md#behavior-checks)

### 路径 B：从当前版本执行到目标版本

1. `command.upgrade` 创建 `ScriptDirectory`，将版本规划回调交给 `EnvironmentContext`，运行应用 `env.py`。
2. `env.py` 创建/复用连接，配置 `MigrationContext`，进入逻辑事务。
3. runtime 读取数据库 heads；回调用 Revision DAG 算出尚未应用的脚本，升级顺序尊重父节点及依赖。
4. 逐项调用 revision 的 `upgrade()`；`op.*` 分派为 SQLAlchemy / 方言 DDL，执行到数据库。
5. 单项函数成功返回后，`HeadMaintainer` 推进数据库 heads。函数抛错时停止，后续步骤不继续；此前变更是否回滚取决于实际事务能力。

调用者、直接实现及失败边界见 [E04–E07](evidence.md#e04)、[E14](evidence.md#e14)。SQLite 失败注入发现：建表后抛错，表仍存在，但 heads 为空；直接重试又报表已存在。这说明不能仅依据未推进的版本号判断“什么都没做”。[V10](validation.md#behavior-checks)

### 版本图与数据库状态

```mermaid
flowchart LR
  R0[r002: 共同父版本] --> A[r003a: 分支 A]
  R0 --> B[r003b: 分支 B]
  A --> M[r004: merge revision]
  B --> M
```

此图对应实际 V04 用例。`upgrade head` 在两头时拒绝猜测；`upgrade heads` 应用两个分支后，版本表包含 `r003a`、`r003b` 两行。创建空 merge revision 并升级后，表中变为 `r004` 一行。如果两分支修改冲突，开发者必须处理迁移语义；这个 merge 只表达依赖汇合。[E05–E06](evidence.md#e05)、[V04](validation.md#behavior-checks)

| 概念 | 含义与作用 | 容易误解的边界 |
| --- | --- | --- |
| `revision` / `down_revision` | 版本标识与一个或多个父版本；确定依赖关系 | 执行顺序不由文件名或创建时间决定 |
| `head` / `heads` / `base` | 图的末端集合与起点；源码 heads 和数据库当前 heads 分属两个状态 | 多头时单数 head 可能不明确 |
| `branch_labels` / `depends_on` | 命名分支与额外依赖 | 分支依赖需要结合整个图理解，不能简化为整数版本号 |
| `env.py` / `target_metadata` | 环境策略与希望达到的模型结构 | Alembic 不会自动发现所有业务模型 |
| `UpgradeOps` / `DowngradeOps` | 可比较、渲染、改写的迁移操作树 | 结构逆操作不等于业务数据恢复方案 |
| `alembic_version` | 当前已应用的版本位置集合 | 默认不是全量审计日志、schema 快照或文件校验记录 |
| `stamp` | 声明数据库已处于某个 revision，仅改版本表 | 应先独立确认 schema 基线等价；不能用于补齐缺失 DDL |

概念的实现依据见 [E03](evidence.md#e03)、[E05–E08](evidence.md#e05)、[E17](evidence.md#e17)。

## 6. 关键设计与取舍

| 设计 | 具体实现 | 收益 | 代价与成立条件 |
| --- | --- | --- | --- |
| 应用持有可执行迁移环境 | `env.py` + Config + EnvironmentContext | 容易共享应用连接、配置模型、实现租户/发布策略 | 行为取决于项目代码；路径可用性必须验证实际 env.py，不只验证 Alembic 安装。[E03](evidence.md#e03) |
| Revision DAG | 标识与父节点显式建图，拓扑规划 | 能表达分支、汇合和模块间依赖 | 图合法只证明顺序合理，不证明跨分支 DDL 可共存。[E05](evidence.md#e05) |
| 自动生成先做操作 IR | comparator → operation tree → hooks → code | 人工审查与机器改写有共同中间结构，便于加入组织规则 | 比较规则及反射存在盲区，最终脚本仍是采用依据。[E08–E13](evidence.md#e08) |
| operation 与方言分离 | 注册操作，再按 impl 执行/编译 | 相同 DSL 支持多数据库及离线 SQL | 外观一致不等于 DDL、事务、类型和约束语义完全一致。[E07](evidence.md#e07)、[E14](evidence.md#e14) |
| 最小当前状态表 | 存当前 heads，成功步骤推进状态 | 能处理分支汇合，结构简单 | 需另配执行审计、脚本冻结/校验与发布互斥；版本到 head 不能替代 schema 验证。[E06](evidence.md#e06)、[E23](evidence.md#e23) |
| SQLite move-and-copy | 重建临时表、复制数据、替换旧表 | 将 SQLite 的特殊结构变更流程封装 | 大表复制和约束/外键细节需要专门评估；离线模式需完整旧表定义。[E15–E16](evidence.md#e15) |

`autocommit_block()` 是显式突破事务边界的扩展点：进入前会提交已有事务。它提供执行特殊 DDL 的手段，同时要求发布方承认可能发生部分提交；不能据 README 的事务能力介绍承诺整批迁移始终可回滚。[E14](evidence.md#e14)

## 7. 适用与不适用场景

| 场景 / 需求 | 判断 | 理由 | 前提 / 需补齐 |
| --- | --- | --- | --- |
| Python + SQLAlchemy 2.0 的常规业务后端 | 适合 | 模型、反射和 DDL 接口直接对接，迁移进入代码审查 | 完整模型导入，稳定命名，实际目标数据库回归 |
| 多分支团队协作 | 适合 | 原生 DAG 和 merge | 明确是否允许多头，解决语义冲突并测试最终路径 |
| DBA 需要可审查 SQL | 有条件适合 | 原生 offline 输出 | 明确起止 revision，迁移不能依赖未适配的实时查询/反射 |
| SQLite 应用的结构演进 | 有条件适合 | batch 可重建表 | 验证数据保持、约束与复制成本；本次只覆盖小型本地样例 |
| async SQLAlchemy 应用 | 有条件适合 | AsyncEngine 通过 `run_sync` 桥接 | 验证真实驱动与 event loop 集成，迁移命令保持同步主流程 |
| 多租户 / 多数据库升级 | 有条件适合 | `env.py`、模板及多版本目录提供接入面 | 租户枚举、进度、故障隔离和一致性需具体设计，不能默认跨库原子 |
| 大表无停机变更与大量回填 | 可作为 schema 组件 | 可以分阶段执行结构变更 | 后台任务、双写/兼容窗口、DDL 锁评估和发布治理需另建 |
| 希望模型一改即可无审查自动改库 | 不适合此要求 | rename、CHECK 同名表达式和反射范围都有明确检测边界 | 必须允许审查、验证和手写迁移 |
| 需要通用自动恢复历史数据 | 不适合此要求 | downgrade 是用户脚本，删除信息可能不可逆 | 备份恢复/业务逆变换属于额外方案 |
| 非 Python / 非 SQLAlchemy 组织 | 需另行评估 | 此项目的主要 API 和环境是 Python + SQLAlchemy | 可以写 Python/SQL 集成，但跨技术栈成本与工具替代关系尚未研究 |

判断依据为 [E01–E19](evidence.md#e01)、[E22–E23](evidence.md#e22) 及 V01–V10；场景建议是基于这些事实的条件性分析。没有据 SQLite 实测推断 PostgreSQL/MySQL 的可用规模。

## 8. 优点、局限与成熟度

| 优点 / 局限 | 事实与采用影响 |
| --- | --- |
| 执行链透明、接入方式可控 | 环境、脚本、版本图、操作与方言职责分离，易于追踪故障和接入发布策略；相应集成责任落在团队。[E03–E07](evidence.md#e03) |
| 能形成可审查的迁移资产 | 文件、依赖与候选操作可随应用版本保存；应冻结已发布脚本，另保留执行日志。[E05–E06](evidence.md#e05)、[E13](evidence.md#e13) |
| 自动生成与 `check` 有已知盲区 | rename 产生增删；可选 CHECK 不识别同名表达式修改；未纳入 metadata 的共享表可被列为删除。[E09–E11](evidence.md#e09)、V06–V08 |
| schema 回退与业务恢复分属不同问题 | 本次删除 `note` 列再升级后，原值成为 NULL；失败还可能留下未记录的结构。[V03、V10](validation.md#behavior-checks) |
| 部署保障不由核心自动完成 | 默认版本表没有 checksum/审计字段；默认主链未发现发布级互斥锁。外部工作流或自定义 env.py 可以补齐。[E06](evidence.md#e06)、[E23](evidence.md#e23) |
| 升级兼容需要回归 | 1.20.0 将 SQLAlchemy 最低版本提到 2.0，并修复多个 batch/CHECK 命名问题；不能把成熟解释为所有升级无风险。[E01](evidence.md#e01)、[E21](evidence.md#e21) |

截至 2026-10-12：官方 tag/changelog 提供 1.20.0 及近期修复记录；GitHub 元数据 `archived=false`、`pushed_at=2026-10-05T12:11:01Z`。源码包含多数据库方言、版本遍历、batch、自动生成和插件测试，CI 定义了多个操作系统、Python 3.10–3.15 与 SQLAlchemy 2.0/main 的矩阵。这些支撑“持续维护、工程覆盖较广”的判断；本次未检查最新 CI 的全部执行结果、issue 处理效率或维护者分布。[E21](evidence.md#e21)、[上游查询快照](upstream-snapshot.json)

起步配置成本较低；实际采用成本主要是现有数据库基线对齐、模型/约束命名整理、迁移脚本审查、目标数据库回归以及发布时机和兼容窗口。已有数据库可用 `create_all + stamp` 思路建立基线，但必须先证明结构等价；本次 stamp 的反例说明只改版本号无法完成这一步。[E17](evidence.md#e17)、V05

## 9. 上手路径与验证情况

### 最小上手路径

从已有 SQLAlchemy 模型变更开始的完整流程，见[姓名改名与新增邮箱：自动生成、审查、升级和回滚](model-change-walkthrough.md)。该示例明确区分操作说明、实际验证和人工处理环节。

以下是基于同版本官方教程整理的独立 SQLite 示例，与本次 10 项验证的执行方法分开。放在新的演示目录，使用临时数据库。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install 'alembic==1.20.0' 'SQLAlchemy>=2.0,<2.1'
alembic init migrations
```

建立 `models.py`：

```python
from sqlalchemy import Column, Integer, MetaData, String, Table

metadata = MetaData()
Table(
    "account", metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(40), nullable=False),
)
```

将 `alembic.ini` 的 `sqlalchemy.url` 设置为 `sqlite:///demo.db`；在 `migrations/env.py` 导入 `models.metadata`，将 `target_metadata = None` 替换为 `target_metadata = metadata`。SQLite 若需生成 batch 脚本，在 online 的 `context.configure()` 中增加 `render_as_batch=True`。模型导入范围应完整。[E03](evidence.md#e03)、[E15](evidence.md#e15)

```sh
alembic revision --autogenerate -m 'create account'
# 审查生成的 upgrade / downgrade，再执行
alembic upgrade head
alembic current --check-heads
alembic check
```

预期结果是生成 account 的迁移文件、实际创建业务表并记录 head；`check` 在无可检测差异时通过。改模型后重复“生成 → 审查 → 升级 → 比较”的流程。若需 SQL 交付，使用明确范围，例如 `alembic upgrade base:head --sql`；它仍执行迁移 Python 代码，不能自动离线化实时查询。[E08](evidence.md#e08)、[E16–E17](evidence.md#e16)

生产集成建议基于本次边界分析：由受控发布步骤串行执行迁移，在一次性测试库验证全新建库及从真实旧版本升级；`current --check-heads` 核对版本，`check` 核对其能检测的结构差异，另验证关键对象和数据不变量。应用副本启动时同时迁移、大表变更和数据回填，需要独立演练。[E14](evidence.md#e14)、[E19](evidence.md#e19)、[E23](evidence.md#e23)

### 实际验证

环境：macOS 14.6 ARM64、Python 3.14.6、固定源码 Alembic 1.20.0、SQLAlchemy 2.0.54、SQLite 3.53.3。只在研究专用隔离环境安装依赖，数据库是自动删除的临时文件/内存库。

| 核验组 | 实际结果 | 支持范围 |
| --- | --- | --- |
| 自动生成、升级、`check` | V01、V02 通过 | 区分候选与执行；发现模型漂移；拒绝未到版本 heads 的生成检查 |
| batch 与 schema 回退 | V03 通过 | 保持剩余列样例数据；重加已删列不恢复原值 |
| 分支与 merge | V04 通过 | 多头歧义、版本表两行、合并为一行、回退到共同父版本 |
| stamp 与版本检查 | V05 通过 | 空业务 schema 可被 stamp 到 head，版本检查仍通过 |
| rename、共享表、CHECK | V06–V08 通过 | 具体增删操作、过滤效果、CHECK 默认/启用/同名表达式盲区 |
| offline 与失败注入 | V09、V10 通过 | SQL 输出、batch 反射限制、默认 SQLite 部分失败与重试错误 |

详细方法、边界与复现方式见 [validation.md](validation.md)，结果见 [runtime-validation.json](runtime-validation.json)。未运行官方测试全集，未启动服务或连接外部数据库；没有性能、全方言或生产可靠性结论。

## 10. 研究结论与可借鉴点

本次建议：对 Python + SQLAlchemy 2.0 的业务系统，采用 Alembic 管理 schema 版本与迁移执行，并把脚本审查、目标数据库验证和发布治理作为落地条件。若核心要求是自动理解模型变化、无审查改库或自动恢复删除的数据，这个建议不成立。

最值得借鉴的设计是显式依赖图、可改写的 operation IR、与业务环境分离的执行上下文，以及执行成功后推进状态。它们适合其他“生成计划 → 人工审查 → 按依赖执行 → 记录进度”的变更工具。实现时还需明确事务能力、部分提交与恢复策略，不能只复用版本号模型。[E04–E08](evidence.md#e04)、[E12–E15](evidence.md#e12)

会改变采用建议的关键未知项：

| 未决问题 | 需要取得的证据 |
| --- | --- |
| 目标 PostgreSQL/MySQL 的特殊 DDL、类型、约束是否可靠 | 用实际驱动和代表性旧 schema 执行升级，检查反射、候选 SQL、事务与失败残留 |
| 大表结构变更能否满足发布窗口 | 测量目标 DDL/复制耗时、锁等待、资源与应用兼容窗口 |
| 项目已有 schema 与迁移历史是否一致 | 比较真实 schema 与 metadata，验证基线；不要直接 stamp 掩盖缺口 |
| 是否有并发执行和部分失败恢复需求 | 演练发布互斥、重复调用、失败位置与恢复流程 |
| 是否依赖 1.4、第三方插件或完整数据库对象检测 | 先验证版本兼容和扩展覆盖，再决定升级/采用范围 |

## 参考资料与相关产物

- [固定版本 README](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/README.rst) · [教程](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/docs/build/tutorial.rst)
- [自动生成与限制](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/docs/build/autogenerate.rst) · [分支](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/docs/build/branches.rst) · [cookbook](https://github.com/sqlalchemy/alembic/blob/db53474a48914b6b228ca85d4f9cd160c2821cd5/docs/build/cookbook.rst)
- [源码证据](evidence.md) · [验证记录](validation.md) · [迁移执行架构图](assets/architecture.html) · [核心执行流程图](assets/core-flow.html) · [上游快照](upstream-snapshot.json)
- [SQLAlchemy 模型变更完整示例](model-change-walkthrough.md)
- [证据清单](evidence-manifest.json) · [行为验证结果](runtime-validation.json) · [报告检查结果](artifact-validation.json)
- [研究总索引](../INDEX.md) · [研究流程](../../.agents/references/research-workflow.md)
