# WP-001 Pi 轨迹采集扩展

## 1. 目标

通过 Pi 官方扩展机制采集一次执行的会话、Trace、Turn、模型调用、工具调用、时间、状态和关系，并持久化为版本化轨迹，不修改 Pi 核心。

## 2. 范围

- 包含：
  - Pi 1.5.x 扩展生命周期事件订阅。
  - Trace 开始/结束、Turn、模型调用、工具调用的最终记录。
  - TTFT、首个输出片段类型、模型生成整体耗时。
  - 工具开始/结束、错误、嵌套调用元数据。
  - schema 版本、Pi 版本、采集来源。
  - 采集错误隔离和部分数据标记。
- 不包含：
  - 页面渲染。
  - 历史会话 UI。
  - 修改 Pi 源码或维护 fork。
  - 实时推送协议。

## 3. 关键业务规则

- 调用完成后才写入持久化记录。
- `agent_settled` 是当前 Trace 最终停止信号；重试、压缩和运行中的后续消息并入当前 Trace。
- TTFT 不可靠时记录 `null/unknown`，不得复制整体生成耗时。
- 采集器异常不得阻断 Pi；记录采集错误并将 Trace 标记为部分数据。
- 只记录有事件证据的父子/并行关系。
- 轨迹文件不得包含认证凭据或完整 system prompt。

## 4. 接口契约（逻辑接口）

| 方法 | 路径 | 说明 | 关键入参/出参 | 错误码 |
|---|---|---|---|---|
| 事件 | Pi `agent_start` | 开启 Trace | traceId、开始时间、sessionId | `TRACE_ALREADY_OPEN` |
| 事件 | Pi `turn_start/turn_end` | 记录 Turn 边界 | turnId、索引、状态、起止时间 | `TURN_SEQUENCE_INVALID` |
| 事件 | Pi `message_update/message_end` | 记录模型调用与流式指标 | callId、TTFT、首片段类型、生成耗时、usage | `MODEL_EVENT_INCOMPLETE` |
| 事件 | Pi `tool_execution_start/end` | 记录工具调用 | callId、工具名、参数摘要、结果摘要、状态、耗时 | `TOOL_PAIR_MISSING` |
| 事件 | Pi `agent_settled` | 完成 Trace | 结束时间、aborted、完整性 | `TRACE_FINALIZE_FAILED` |
| 文件 | 本地 Trace 输出 | 供页面与导入器读取 | 一个 Trace 一个文件，附带 schemaVersion | `WRITE_FAILED` |

具体文件路径、包名和扩展分发方式由架构师在设计阶段确定。

## 5. 数据模型（逻辑实体）

| 实体 | 关键字段 | 约束 |
|---|---|---|
| TraceRecord | traceId、sessionId、schemaVersion、piVersion、source、startedAt、endedAt、status、completeness | traceId 唯一；结束时间不早于开始时间 |
| TurnRecord | turnId、traceId、index、startedAt、endedAt、status | 同一 Trace 内 index 唯一递增 |
| CallRecord | callId、traceId、turnId、type、parentCallId、startedAt、durationMs、status、summaries | type=model/tool；父级必须同 Trace |
| ModelMetrics | provider、model、TTFT、firstOutputType、generationDuration、tokens、stopReason | TTFT ≤ generationDuration；未知值显式保存 |
| ToolMetrics | toolName、argumentsSummary、resultSummary、errorSummary | 参数/结果需限制长度和脱敏 |
| CaptureError | code、event、message、occurredAt | 不包含凭据和完整 prompt |

## 6. 验收标准（可勾选）

- [ ] 一次真实 Pi 对话可产出一个版本化 Trace 文件。
- [ ] 同一 Session 的两次独立请求产出两条 Trace。
- [ ] 每次模型调用有开始、TTFT、生成整体耗时、首片段类型、Provider、模型、Token 和停止原因；不可得值显示/保存为未知。
- [ ] 每次工具调用开始与结束按 ID 正确配对，失败和取消可区分。
- [ ] 运行中的 steering/follow-up、重试和压缩不提前切断 Trace。
- [ ] 扩展异常不阻断 Pi 对话，且 Trace 标记部分数据。
- [ ] 输出中不含认证凭据、完整 system prompt 或未脱敏敏感值。
- [ ] Pi 1.5.2 上完成至少一次端到端采集验证。

## 7. 三色权限标签

- ✅ Always：新增扩展代码、扩展测试、示例轨迹格式。
- ⚠️ Ask First：修改持久化路径、状态枚举、schema 主版本、支持的 Pi 版本。
- 🚫 Never：修改 Pi 核心源码、写入认证文件、收集 system prompt 全文、阻塞 Pi 对话。

## 8. 依赖

- 依赖 WP：无。
- 被依赖：WP-002、WP-007。
- 已确认产品输入：DEC-004、DEC-005、DEC-008。

## 9. 负责角色

后端开发（Node.js/TypeScript）；架构师负责扩展边界与数据契约评审。
