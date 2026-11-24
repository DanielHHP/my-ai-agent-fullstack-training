# 持久化与逻辑数据模型设计

## 1. 存储结论

首版不使用关系型数据库、ORM 或 SQL 表。Trace 是本地只读产物，采用版本化 JSON 文件：

- 无多用户和并发写事务需求。
- 单次 Trace 可以整体校验、复制和用于离线示例。
- 文件本身是审计对象，便于跨 Pi 版本保存和迁移。
- `deliverables/sql/` 不包含业务表结构。

## 2. 文件目录

默认根目录：

```text
${PI_TRACE_VISUAL_DIR:-~/.pi/agent/trace-visual}/
├── v1/
│   ├── sessions/
│   │   └── <sessionId>/
│   │       └── <traceId>.trace.json
│   └── raw/
│       └── <traceId>/
│           └── <callId>.raw.json
└── examples/
    └── default.trace.json
```

约束：

- `sessionId`、`traceId`、`callId` 必须通过允许字符校验后才能拼接路径。
- Trace 根目录由服务端环境变量确定，API 不接受路径参数。
- 目录权限建议 `0700`，文件权限 `0600`。
- 写入顺序：同目录临时文件 → flush → 原子 rename → 目录存在性复核。
- 失败不覆盖旧文件；诊断只记录文件名和错误码，不记录正文。

## 3. Trace v1 文件

文件名为 `<traceId>.trace.json`。逻辑结构：

```json
{
  "schemaVersion": 1,
  "meta": {
    "traceId": "uuid",
    "sessionId": "session-id",
    "piVersion": "1.5.2",
    "source": "pi-extension",
    "createdAt": "2026-11-24T01:02:03.000Z",
    "timeZone": "Asia/Shanghai"
  },
  "session": {
    "id": "session-id",
    "name": "Session display name",
    "cwdSummary": "<workspace>",
    "startedAt": "2026-11-24T01:01:00.000Z",
    "branch": "active"
  },
  "trace": {
    "id": "uuid",
    "startedAt": "2026-11-24T01:02:03.000Z",
    "endedAt": "2026-11-24T01:02:31.000Z",
    "durationMs": 28000,
    "status": "completed",
    "completeness": "complete"
  },
  "turns": [
    {
      "id": "turn-1",
      "index": 1,
      "startedAt": "2026-11-24T01:02:03.000Z",
      "endedAt": "2026-11-24T01:02:12.000Z",
      "durationMs": 9000,
      "status": "success",
      "callIds": ["model-1", "tool-1", "tool-2"]
    }
  ],
  "calls": [
    {
      "id": "model-1",
      "traceId": "uuid",
      "turnId": "turn-1",
      "type": "model",
      "name": "deepseek-chat",
      "parentCallId": null,
      "startedAt": "2026-11-24T01:02:03.000Z",
      "durationMs": 4200,
      "status": "success",
      "inputSummary": "Analyze repository...",
      "outputSummary": "I will inspect...",
      "errorSummary": null,
      "model": {
        "provider": "deepseek",
        "model": "deepseek-chat",
        "ttftMs": 860,
        "firstOutputType": "thinking",
        "generationMs": 4200,
        "usage": {
          "input": 820,
          "output": 94,
          "totalTokens": 914,
          "cacheRead": 0,
          "cacheWrite": 0,
          "reasoning": 20
        },
        "stopReason": "toolUse"
      }
    },
    {
      "id": "tool-1",
      "traceId": "uuid",
      "turnId": "turn-1",
      "type": "tool",
      "name": "read",
      "parentCallId": null,
      "startedAt": "2026-11-24T01:02:08.000Z",
      "durationMs": 420,
      "status": "success",
      "inputSummary": "Read src/index.ts",
      "outputSummary": "File content truncated to 2 KB",
      "errorSummary": null,
      "tool": {
        "toolName": "read",
        "argumentsSummary": "{\"path\":\"<workspace>/src/index.ts\"}",
        "resultSummary": "export function...",
        "rawRef": "raw/uuid/tool-1.raw.json"
      }
    }
  ],
  "relations": [
    {
      "kind": "parallel",
      "callIds": ["tool-1", "tool-2"],
      "evidence": "time-overlap"
    }
  ],
  "warnings": []
}
```

## 4. 字段约束

| 实体/字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| `schemaVersion` | integer | 是 | 当前固定为 `1` |
| `meta.traceId` | UUID string | 是 | 与文件名一致 |
| `meta.sessionId` | string | 是 | 与目录一致 |
| `meta.piVersion` | semver string | 是 | 采集时的 Pi 版本 |
| `trace.status` | enum | 是 | `completed` / `cancelled` / `failed` / `unknown` |
| `trace.completeness` | enum | 是 | `complete` / `partial` |
| `turn.index` | integer | 是 | 从 1 开始，单调递增 |
| `call.type` | enum | 是 | `model` / `tool` |
| `call.status` | enum | 是 | `success` / `failed` / `cancelled` / `unknown` |
| `call.durationMs` | integer | 是 | 非负；与时间关系一致 |
| `model.ttftMs` | integer/null | 是 | `null` 表示未知；非负且 ≤ generationMs |
| `model.firstOutputType` | enum | 是 | `thinking` / `text` / `tool_call` / `unknown` |
| `usage.totalTokens` | integer/null | 是 | 负值非法；未知使用 null |
| `tool.toolName` | string | 是 | 1-128 字符 |
| `relations.kind` | enum | 是 | `parallel` / `parent-child` |
| `relations.evidence` | string | 是 | 必须为 `time-overlap`、`nestedCalls` 或事件关联 |

时间戳使用 ISO 8601 UTC 字符串；显示时按用户本地时区格式化。持续时间由单调时钟测得，不可由时间戳差值替代。

## 5. 数据不变量

1. `traceId` 全局唯一，且一个文件只包含一个 Trace。
2. 同一 Session 可存在多个 Trace 文件。
3. `trace.endedAt >= trace.startedAt`；partial 时 `endedAt` 可为 null。
4. `TTFT <= generationMs`；TTFT 不支持时只能为 null。
5. 工具调用 ID 在 Trace 内唯一；`parentCallId` 必须指向同一 Trace。
6. 模型调用行始终属于一个 Turn。
7. 并行关系只能由时间重叠或显式关系证据产生。
8. 未完成的调用不进入持久化 `calls` 数组。
9. `unknown` 仅用于已结束但结果不可判断的调用。

## 6. 派生数据

以下字段不持久化，由 M02/M03 在读取时计算：

- `summary.totalDurationMs`
- `summary.turnCount`
- `summary.callCount`
- `summary.modelCallCount`
- `summary.toolCallCount`
- `summary.errorCount`
- `summary.mainModel`

避免缓存摘要与源数据漂移。页面必须使用派生值，而不是人工填写值。

若 partial Trace 缺少可靠结束时间，`summary.totalDurationMs` 返回 `null`，不得以 0 冒充已知时长。

## 7. Raw Payload

Raw 数据与主 Trace 文件分离：

- `rawRef` 是相对当前 v1 根目录的受限路径。
- 单次调用 raw 文件未压缩上限 256 KB；超出时截断并标记 `truncated=true`。
- 摘要字段上限 8 KB，命令行和路径按需截断。
- API 输出前执行密钥、Cookie、认证头、环境变量值脱敏。
- `redactedFields` 记录被隐藏的字段名，不记录原值。
- 原始内容默认不预加载，仅由明确的展开动作请求。

## 8. 目录索引与缓存

- 启动时扫描 `v1/sessions/*/*.trace.json`。
- 缓存键：`path + mtimeMs + size + schemaVersion`。
- 缓存索引：`sessionId → trace metadata`，`traceId → normalized record`。
- 单文件解析失败只产生 `CatalogWarning`，不阻断其他文件。
- 未知 schema 主版本不进入索引；返回原因。
- 不持久化派生索引；重启可重建，避免第二份状态真相。

## 9. 数据生命周期

- 扩展启用前的 Pi 原始 session 不迁移。
- 用户删除 Trace 文件即删除该 Trace；应用不提供隐式删除。
- 读取只发生在本机；示例数据由 fixture 提供，不与真实 Trace 混写。
- 迁移到未来主版本时新建 schema 解析器，不覆盖 v1 文件。
