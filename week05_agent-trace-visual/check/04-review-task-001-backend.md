# TASK-001 后端设计符合性审查

| 项目 | 内容 |
|---|---|
| 审查日期 | 2026-11-24 |
| 设计依据 | `plans/DES-001-轨迹采集与数据基础.md`、`design/02-system-architecture.md`、`design/03-database-design.md`、`design/04-api-design.md` |
| 范围 | TASK-001 后端与 Pi 扩展 |

| 编号 | 检查项 | 结果 | 证据 |
|---|---|---|---|
| DC-01 | 使用 Pi 官方扩展 API，不修改 Pi 核心 | ✅ | `backend/src/extension/index.ts` |
| DC-02 | Trace 在 `agent_start` 开启、`agent_settled` 结束 | ✅ | 扩展事件注册、TraceBuilder 集成测试 |
| DC-03 | retry/steering/follow-up 在未 settled 前不新建 Trace | ✅ | 已有活动 builder 时记录信息级 warning |
| DC-04 | Turn 按 `turn_start/turn_end` 记录 | ✅ | `TraceBuilder.startTurn/endTurn` |
| DC-05 | 模型调用记录 Provider、模型、Token、停止原因、TTFT、首片段类型和整体耗时 | ✅ | `message_update/message_end` 映射 |
| DC-06 | 工具调用记录名称、参数/结果/错误摘要、耗时和父调用 ID | ✅ | `tool_execution_start/end` 映射 |
| DC-07 | 未完成调用不持久化 | ✅ | `TraceBuilder.finish` 丢弃未完成调用并标记 partial |
| DC-08 | Trace 使用 v1 JSON，一 Trace 一文件 | ✅ | `TraceWriter` |
| DC-09 | 原子写入与 0600/0700 权限 | ✅ | `TraceWriter`、写入测试 |
| DC-10 | 原始内容捕获与 API 双层脱敏基础 | ✅ | `redaction.ts`、extension raw 测试 |
| DC-11 | raw 上限与 truncation | ✅ | 256 KB 文件上限、单字段截断 |
| DC-12 | 路径限定在 Trace 根目录 | ✅ | `trace-root.ts`、安全测试 |
| DC-13 | Catalog 按 mtime+size 缓存 | ✅ | `TraceCatalog.readTrace` |
| DC-14 | 同一 Session 多 Trace 分组 | ✅ | Catalog 集成测试 |
| DC-15 | 损坏与不支持版本隔离 | ✅ | Catalog 集成测试 |
| DC-16 | 读取 API 符合只读约定 | ✅ | `/workspaces`、`/sessions`、`/sessions/:id/traces`、`/traces/:id` |
| DC-17 | 缺失 TTFT 为 null，不复制整体耗时 | ✅ | Builder 单测 |
| DC-18 | 父子和并行关系需要证据 | ✅ | 父子 ID 和区间重叠关系测试 |

## 结论

- 设计符合项：18/18
- Blocker/Critical：0
- 结论：✅ TASK-001 后端实现符合设计，可进入前端消费或真实 Pi 验收。
