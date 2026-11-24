# 设计上下文

| 项目 | 内容 |
|---|---|
| 系统名称 | Pi 轨迹可视化器（Pi Trace Visualizer） |
| 架构类型 | 单体架构 |
| 设计版本 | v1.0 |
| 日期 | 2026-11-24 |
| 需求基线 | `docs/product-requirements-analysis.md` |
| 产品决策 | `check/01-product-decisions.md` |

## 1. 事实表

### 1.1 业务功能清单

| 功能编号 | 功能名称 | 功能概述 | 来源 |
|---|---|---|---|
| F-01 | 轨迹采集 | 通过 Pi 扩展记录 Trace、Turn、模型调用、工具调用、状态与关系 | FR-001 |
| F-02 | Trace 数据契约 | 实时采集、示例和历史 Trace 使用同一版本化结构 | FR-001、FR-008、NFR 10.3 |
| F-03 | 历史轨迹发现 | 自动扫描扩展已知目录，读取启用扩展后产生的当前活动分支 Trace | FR-008 |
| F-04 | 导航与汇总 | 展示工作区、Session、Trace 和 Trace 级指标 | FR-002、页面要求 |
| F-05 | 时间轴 | 展示压缩总览、Turn 分组、真实比例/等宽步骤、并行与父子关系 | FR-004、FR-004A |
| F-06 | 调用详情 | 展示通用字段、模型字段、工具字段和安全原始数据 | FR-003、FR-003A、FR-006 |
| F-07 | 状态与降级 | 展示成功、失败、取消、未知以及完整/部分数据 | FR-005 |
| F-08 | 筛选、搜索、折叠 | 支持局部结果定位和两种折叠模式 | FR-007、FR-007A |
| F-09 | 页面状态与示例 | 提供加载、空、失败、部分数据和离线示例 | FR-009、示例场景 |
| F-10 | 安全与隐私 | 本机访问、路径约束、脱敏、原始内容默认折叠 | 安全要求 |

### 1.2 实体清单

| 实体 | 来源功能 | 关键字段 |
|---|---|---|
| Workspace | F-04 | workspaceId、name、sourceType、readOnly |
| Session | F-03、F-04 | sessionId、name、cwdSummary、startedAt、traceIds |
| Trace | F-01、F-02、F-04 | traceId、sessionId、schemaVersion、piVersion、startedAt、endedAt、status、completeness |
| Turn | F-01、F-05 | turnId、traceId、index、startedAt、endedAt、status、callIds |
| Call | F-01、F-05、F-06 | callId、traceId、turnId、type、parentCallId、name、startedAt、durationMs、status、summaries |
| ModelCallDetail | F-01、F-06 | provider、model、ttftMs、firstOutputType、generationMs、usage、stopReason |
| ToolCallDetail | F-01、F-06 | toolName、argumentsSummary、resultSummary、errorSummary、rawPayloadRef |
| TraceSummary | F-04 | totalDurationMs、turnCount、callCount、modelCallCount、toolCallCount、errorCount、mainModel |
| CaptureWarning | F-07 | code、severity、message、occurredAt |
| RawPayload | F-06、F-10 | ref、contentPreview、truncated、redactedFields |

### 1.3 角色与权限

| 角色 | 菜单权限 | 数据权限 |
|---|---|---|
| 本地用户 | 查看工作区、Session、Trace、调用详情和示例 | 仅访问配置的本地 Trace 根目录；只读 |

首版无登录、角色管理和多租户权限。

### 1.4 业务流程

| 流程 | 触发条件 | 主步骤 | 异常分支 |
|---|---|---|---|
| 实时采集 | Pi 用户请求触发 `agent_start` | 建立 Trace → 记录 Turn/Call → `agent_settled` 完成持久化 | 采集异常记录 warning；退出时未完成标记 partial |
| 历史发现 | 页面启动或刷新 | 扫描 Trace 根目录 → 校验文件 → 构建 Session/Trace 索引 | 单文件损坏隔离，返回 warning |
| 浏览分析 | 用户选择 Trace | 读取 Trace → 计算汇总 → 渲染总览/时间轴 → 选择调用查看详情 | 空/失败/部分数据状态 |
| 搜索折叠 | 用户输入筛选/切换折叠 | 计算可见调用 → 保持汇总与真实时间 → 更新详情状态 | 零结果显示重置入口 |

### 1.5 输入输出要素

| 字段 | 类型 | 必填 | 校验 |
|---|---|---|---|
| traceId | string | 是 | UUID；全局唯一 |
| sessionId | string | 是 | 与 Pi session 对应 |
| startedAt / endedAt | ISO 8601 string | 是/部分数据可空 | 结束时间不早于开始时间 |
| durationMs | integer | 是 | 非负；与起止时间一致 |
| call.type | enum | 是 | `model` / `tool` |
| call.status | enum | 是 | `success` / `failed` / `cancelled` / `unknown` |
| model.ttftMs | integer/null | 是 | 非负，且不大于 generationMs |
| model.firstOutputType | enum | 是 | `thinking` / `text` / `tool_call` / `unknown` |
| usage.totalTokens | integer/null | 是 | 非负 |
| tool.argumentsSummary / resultSummary | string | 是 | 脱敏、长度受限 |
| completeness | enum | 是 | `complete` / `partial` |

### 1.6 性能指标

| 指标 | 目标 |
|---|---|
| 常规 Trace | 50 Turn / 500 Call 快速加载并保持流畅交互 |
| 大型 Trace | 2000 Call 通过折叠、筛选或虚拟化保持可用 |
| API 读取 | 本地缓存命中后返回规范化 Trace，不将完整历史重复解析到前端 |
| 时间轴 | 视口外调用不参与 DOM 渲染，滚动时仍保持选择和详情同步 |

### 1.7 外部系统对接

| 外部系统 | 对接方式 | 数据流向 |
|---|---|---|
| Pi Coding Agent 1.5.x | 官方 TypeScript Extension API | Pi 生命周期事件 → 扩展内存 TraceBuilder → 本地 Trace 文件 |
| 本地文件系统 | Node.js `fs`，只读 Trace 根目录 | Trace 文件 → 数据目录索引 → API |
| 浏览器 | 同源 HTTP/JSON | 本地 API → Vue 前端 |

不调用远程模型，不连接数据库或消息队列。

## 2. 已确认决策摘要

- 单体架构；Node.js/TypeScript 扩展与本地 API；Vue 3 前端。
- 无数据库，Trace 使用版本化 JSON 文件。
- 首版静态回放，不监听实时更新。
- 自动扫描扩展已知目录；不提供上传和任意路径读取。
- 只导入当前活动分支。
- Trace 从 `agent_start` 到 `agent_settled`；未 settled 的追加消息、重试、压缩和用户等待并入当前 Trace。
- 支持 Pi 1.5.x，1.5.2 为实测基线。
- Token 为 P0；TTFT 、Token、关系缺失时显示“未知”。
- 原始内容默认折叠并脱敏。

## 3. 跨文档引用索引

| 类型 | 标识 | 权威文档 |
|---|---|---|
| 模块 | M01 `capture`、M02 `trace-contract`、M03 `catalog`、M04 `trace-visualization`、M05 `call-inspection`、M06 `demo-quality` | `design/_module-split.md` |
| 关键决策 | TD-001 至 TD-014 | `design/_technical-decisions.md` |
| 数据文件 | `trace-v1.json` | `design/03-database-design.md` |
| API 根路径 | `/api/v1` | `design/04-api-design.md` |
| 页面路由 | `/traces/:traceId` | `design/05-frontend-design.md` |

## 4. 进度看板

| 文档 | 状态 |
|---|---|
| `_design-context.md` | ✅ 已完成 |
| `_module-split.md` | ✅ 已完成 |
| `_technical-decisions.md` | ✅ 已完成 |
| `01-tech-stack.md` | ✅ 已完成 |
| `02-system-architecture.md` | ✅ 已完成 |
| `03-database-design.md` | ✅ 已完成 |
| `04-api-design.md` | ✅ 已完成 |
| `05-frontend-design.md` | ✅ 已完成 |
| `07-deployment-design.md` | ✅ 已完成 |
| `08-security-design.md` | ✅ 已完成 |
| `_application-architecture.md` | ⏭️ 不适用，单体架构 |
| `06-mobile-design.md` | ⏭️ 不适用，首版无移动端应用 |

## 5. 待确认事项

无。产品级决策已冻结；实现层面的非关键细节已记录为技术决策。若后续引入 Python，必须遵守 `python -m venv` 环境隔离约束。
