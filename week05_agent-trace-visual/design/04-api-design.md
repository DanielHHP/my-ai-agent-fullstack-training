# 本地 API 设计

## 1. 通用约定

- Base URL：`http://127.0.0.1:8787/api/v1`
- 协议：只读 HTTP/JSON。
- Content-Type：`application/json; charset=utf-8`
- API 不接受文件路径、上传内容或实时订阅。
- 成功响应：

```json
{
  "data": {},
  "meta": {
    "requestId": "req-uuid",
    "generatedAt": "2026-11-24T01:02:03.000Z"
  }
}
```

- 错误响应：

```json
{
  "error": {
    "code": "TRACE_NOT_FOUND",
    "message": "Trace does not exist or cannot be read.",
    "details": {},
    "requestId": "req-uuid"
  }
}
```

- `cache-control: no-store` 用于 raw 数据；普通目录和 Trace 数据可使用 `private, max-age=0, must-revalidate`。
- 错误消息不包含绝对文件路径、工具原文或凭据。

## 2. 健康与版本

### GET `/api/v1/meta`

返回服务、schema 和 Pi 兼容信息。

```json
{
  "data": {
    "serviceVersion": "0.1.0",
    "schemaVersions": [1],
    "supportedPiVersionRange": ">=1.5.0 <2.0.0",
    "dataSourceLabel": "Local Pi traces",
    "readOnly": true
  }
}
```

错误码：`SERVICE_UNAVAILABLE`。

### GET `/healthz`

无版本前缀；返回 `{ "status": "ok" }`，仅用于本地启动检查。

## 3. 工作区与 Session

### GET `/api/v1/workspaces`

返回唯一的本地工作区。

```json
{
  "data": {
    "items": [
      {
        "id": "local",
        "name": "Local Pi traces",
        "sourceType": "filesystem",
        "readOnly": true
      }
    ]
  }
}
```

### GET `/api/v1/sessions`

查询参数：

| 参数 | 类型 | 默认 | 约束 |
|---|---|---|---|
| `workspaceId` | string | `local` | 首版仅允许 `local` |
| `limit` | integer | 50 | 1-200 |
| `cursor` | string | null | 服务端不透明游标 |

```json
{
  "data": {
    "items": [
      {
        "id": "session-id",
        "name": "Refactor trace viewer",
        "cwdSummary": "<workspace>",
        "traceCount": 2,
        "lastActivityAt": "2026-11-24T01:02:31.000Z"
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "catalogWarnings": []
  }
}
```

错误码：`DATA_SOURCE_UNAVAILABLE`、`INVALID_QUERY`。

### GET `/api/v1/sessions/:sessionId/traces`

```json
{
  "data": {
    "items": [
      {
        "traceId": "uuid",
        "startedAt": "2026-11-24T01:02:03.000Z",
        "endedAt": "2026-11-24T01:02:31.000Z",
        "totalDurationMs": 28000,
        "turnCount": 2,
        "callCount": 4,
        "modelCallCount": 2,
        "toolCallCount": 2,
        "errorCount": 0,
        "mainModel": "deepseek-chat",
        "status": "completed",
        "completeness": "complete"
      }
    ]
  }
}
```

错误码：`SESSION_NOT_FOUND`、`TRACE_PARSE_FAILED`、`UNSUPPORTED_TRACE_VERSION`。

## 4. Trace 详情

### GET `/api/v1/traces/:traceId`

返回一个标准化 TraceView。`summary` 由 M02/M03 派生，`calls[].rawRef` 仅作为不透明引用，不包含正文。

`summary.totalDurationMs` 在 partial Trace 缺少可靠起止时间时为 `null`，页面显示“未知”。

```json
{
  "data": {
    "schemaVersion": 1,
    "traceId": "uuid",
    "session": {
      "id": "session-id",
      "name": "Refactor trace viewer",
      "cwdSummary": "<workspace>"
    },
    "startedAt": "2026-11-24T01:02:03.000Z",
    "endedAt": "2026-11-24T01:02:31.000Z",
    "status": "completed",
    "completeness": "complete",
    "warnings": [],
    "summary": {
      "totalDurationMs": 28000,
      "turnCount": 2,
      "callCount": 4,
      "modelCallCount": 2,
      "toolCallCount": 2,
      "errorCount": 0,
      "mainModel": "deepseek-chat"
    },
    "turns": [],
    "calls": [],
    "relations": []
  },
  "meta": {
    "piVersion": "1.5.2",
    "source": "pi-extension"
  }
}
```

错误码：

| HTTP | code | 场景 |
|---:|---|---|
| 404 | `TRACE_NOT_FOUND` | Trace 不存在 |
| 422 | `UNSUPPORTED_TRACE_VERSION` | schema 主版本不支持 |
| 422 | `TRACE_PARSE_FAILED` | 文件结构或 JSON 无效 |
| 503 | `DATA_SOURCE_UNAVAILABLE` | 根目录不可读 |

## 5. 调用原始数据

### GET `/api/v1/traces/:traceId/calls/:callId/raw`

只有用户主动展开原始内容时请求。服务端重新执行脱敏与长度限制。

```json
{
  "data": {
    "callId": "tool-1",
    "contentType": "application/json",
    "content": {
      "arguments": {},
      "result": {}
    },
    "truncated": false,
    "redactedFields": ["arguments.envValue", "result.headers.authorization"]
  }
}
```

错误码：`TRACE_NOT_FOUND`、`CALL_NOT_FOUND`、`RAW_PAYLOAD_UNAVAILABLE`、`RAW_PAYLOAD_DENIED`。

约束：

- 无 rawRef 时返回 404/`RAW_PAYLOAD_UNAVAILABLE`。
- rawRef 必须精确等于 `raw/<当前traceId安全段>/<当前callId安全段>.raw.json`，解析后仍须位于 Trace 根目录内；越界即 `RAW_PAYLOAD_DENIED`。
- raw 文档必须为 schemaVersion 1，且 callId 与请求调用一致。
- 不返回认证文件、Cookie、完整 system prompt 或未脱敏环境变量。

## 6. 示例

### GET `/api/v1/examples/default`

返回与 TraceView 同构的脱敏示例，不读取真实 Trace 目录。

```json
{
  "data": {
    "schemaVersion": 1,
    "traceId": "example-default",
    "isExample": true,
    "session": { "id": "example-session", "name": "Demo trace" },
    "summary": {},
    "turns": [],
    "calls": [],
    "relations": [],
    "warnings": []
  }
}
```

错误码：`EXAMPLE_LOAD_FAILED`。

## 7. 数据契约映射

| API 字段 | 来源文件字段 | 说明 |
|---|---|---|
| `data.traceId` | `meta.traceId` | 唯一标识 |
| `data.session` | `session` | cwd 已摘要化 |
| `data.startedAt/endedAt` | `trace.startedAt/endedAt` | ISO 8601 |
| `data.summary` | 派生 | 不读取持久化人工值 |
| `data.turns` | `turns` | 按 index 排序 |
| `data.calls` | `calls` | 按 startedAt、类型、ID 稳定排序 |
| `data.relations` | `relations` | 只返回有证据的关系 |
| `calls[].rawRef` | `tool.rawRef` | 不暴露为可拼接的绝对路径 |

## 8. HTTP 安全

- 仅绑定 `127.0.0.1`。
- 校验 `Host` 为 `127.0.0.1:<port>` 或 `localhost:<port>`。
- 不启用 CORS 通配符。
- 只支持 GET；未实现的方法返回 405。
- 请求和响应限制 JSON 大小；所有路由参数使用白名单校验。
- 服务端不反序列化客户端提供的文件系统路径。
- 生产静态托管模式下，未匹配的 `/traces/*`、`/examples/*` GET 请求回退到 `index.html`，支持深链刷新；`/api/*` 未匹配路由仍返回 JSON 404。

## 9. 前端调用映射

| 前端动作 | API |
|---|---|
| 初始加载 | `GET /api/v1/workspaces`、`GET /api/v1/sessions` |
| 选择 Session | `GET /api/v1/sessions/:id/traces` |
| 选择 Trace | `GET /api/v1/traces/:traceId` |
| 展开原始内容 | `GET /api/v1/traces/:traceId/calls/:callId/raw` |
| 打开示例 | `GET /api/v1/examples/default` |

## 10. 版本演进

- 增加可选字段不提升主版本；破坏字段语义或类型时提升 schema 与 API 主版本。
- 首版 API 不要求实时事件和上传端点。
- 实时刷新作为 P1 时，优先新增 `traceVersion`/`updatedAt` 轮询，不改变现有 TraceView 主结构。
