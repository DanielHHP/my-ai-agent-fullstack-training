# 系统架构设计

## 1. 架构总览

系统采用单体架构，由两个进程边界组成：

1. **Pi 扩展进程**：运行在 Pi 内部，订阅官方生命周期事件，维护内存中的 `TraceBuilder`，在 Trace 结束后写入版本化文件。
2. **Trace Visualizer 进程**：Node.js 本地服务，扫描 Trace 文件、构建目录索引、计算派生汇总，并以只读 REST API 向 Vue 前端提供数据。

```text
┌────────────────────────────── Pi process ──────────────────────────────┐
│ M01 Capture                                                            │
│   Pi lifecycle events → TraceBuilder → M02 validation/redaction        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ atomic JSON writes
                                    ▼
                       local Trace Store (v1 JSON)
                                    │
┌──────────────────────── Trace Visualizer process ──────────────────────┐
│ M03 Catalog: bounded scan → validation → in-memory index/cache         │
│ M03 API: GET /api/v1/... → normalized TraceView                        │
│ static hosting: frontend/dist                                          │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ same-origin HTTP JSON
                                    ▼
┌──────────────────────────── Browser ───────────────────────────────────┐
│ M04 Navigation / Summary / Timeline                                    │
│ M05 Selection / Details / Search / Fold                                │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. 模块职责与依赖

| 模块 | 进程 | 职责 | 允许依赖 |
|---|---|---|---|
| M01 Capture | Pi | 事件订阅、TraceBuilder、异常隔离、持久化 | M02 |
| M02 Trace Contract | 两端共享 | schema、枚举、校验、统计、脱敏 | 仅标准库/共享库 |
| M03 Catalog & API | 本地服务 | 根目录约束、扫描、缓存、REST、静态资源 | M02 |
| M04 Trace Visualization | 浏览器 | 导航、指标、时间轴、页面状态 | M03 API、M02 类型 |
| M05 Call Inspection | 浏览器 | 详情、筛选、搜索、折叠、原始数据 | M03 API、M02 类型 |
| M06 Demo & Quality | 测试/开发 | fixture、测试、截图与文档验证 | M01-M05 |

禁止依赖：

- M01 不依赖浏览器、Fastify 或 Vue。
- M04/M05 不直接读取文件路径。
- M03 不接受客户端传入的绝对路径。
- M06 不复制业务计算逻辑。

## 3. TraceBuilder 生命周期

### 3.1 状态机

```text
IDLE
  │ user/custom run starts; agent_start
  ▼
ACTIVE
  ├─ turn_start → open Turn
  ├─ before_provider_request → open ModelCall
  ├─ message_update → first-output marker / first-token elapsed
  ├─ message_end(assistant) → finalize ModelCall
  ├─ tool_execution_start → open ToolCall
  ├─ tool_execution_end → finalize ToolCall
  ├─ turn_end → finalize Turn
  ├─ retry/compaction/steering/follow-up → remain ACTIVE
  ├─ capture error → add warning; remain ACTIVE
  │
  ├─ agent_settled(aborted=false) → FINALIZING → COMPLETE
  └─ agent_settled(aborted=true) → FINALIZING → CANCELLED/PARTIAL

session_shutdown while ACTIVE
  └─ finalize completed data only → PARTIAL
```

### 3.2 事件映射

| Pi 事件 | 系统动作 |
|---|---|
| `agent_start` | 创建 TraceBuilder；记录开始墙钟与单调时钟 |
| `before_provider_request` | 开启模型调用，记录请求开始时间；按 Turn 内请求序号生成 callId |
| `message_update` | 首次收到 `thinking_start/delta`、`text_start/delta` 或 `toolcall_start/delta` 时记录首个输出类型与 TTFT |
| `message_end`（assistant） | 使用最终消息记录 Provider、模型、usage、stopReason、生成耗时与状态 |
| `tool_execution_start` | 开启工具调用；保存工具名、参数摘要、父工具 ID（若有）和开始时间 |
| `tool_execution_end` | 记录结果摘要、错误摘要、状态与 durationMs；无法判断结果时标记 unknown |
| `turn_start/turn_end` | 维护 Turn 边界、索引和 callIds |
| `agent_end` | 不结束 Trace；可能仍有重试、压缩或后续工作 |
| `agent_settled` | 结束 Trace；`aborted=true` 映射为 cancelled/partial，否则 complete |
| `session_shutdown` | 若 Trace 仍活动，仅持久化已完成调用并标记 partial |

### 3.3 Trace 切分

- `agent_start` 开启新 Trace。
- `agent_settled` 结束当前 Trace。
- 未 settled 的 steering/follow-up、重试、溢出恢复和压缩属于同一 Trace。
- 已经 settled 后收到的新用户请求开启新 Trace。
- 同一 Pi Session 可产生多 Trace，Trace 文件是统计边界。

## 4. 关键流程

### 4.1 实时采集与持久化

```text
Pi event
  → event adapter (M01)
  → TraceBuilder in memory (M01)
  → schema validation + redaction (M02)
  → completed-call-only record
  → agent_settled
  → serialize TraceRecord
  → write temp file with 0600
  → atomic rename to v1/sessions/<sessionId>/<traceId>.trace.json
```

任一步骤失败时：

1. 捕获异常，不向 Pi 主流程抛出。
2. 写入 `CaptureWarning` 到内存 TraceBuilder。
3. 尽量持久化已完成数据并标记 `partial`。
4. 若最终文件仍无法写入，Pi 对话继续，错误仅进入本地诊断日志。

### 4.2 历史发现

```text
server start / GET /sessions
  → bounded directory scan
  → compare mtime + size against in-memory cache
  → parse changed files only
  → validate schema
  → isolate invalid files as catalog warnings
  → build session index and trace summaries
```

扫描根目录来自服务端配置，不接受请求参数。损坏文件不会删除或覆盖。

### 4.3 页面浏览

```text
Vue route /traces/:traceId
  → catalogStore loads sessions/traces
  → traceStore loads normalized TraceView
  → domain computes selected trace summary
  → viewStore derives visible calls from filter/search/fold state
  → timeline renders viewport rows
  → selection updates detail panel
```

## 5. 数据与缓存

### 5.1 服务端缓存

- 内存索引键：规范化文件路径。
- 缓存键：`mtimeMs + size + schemaVersion`。
- 命中缓存时不重复解析文件。
- Trace detail 可使用 LRU 缓存，容量默认 20 条。
- 缓存内容仅为已验证的规范化数据，不缓存凭据。

### 5.2 浏览器缓存

- Pinia 保存当前 Session/Trace，不写入 LocalStorage。
- 路由切换后旧 Trace 数据可短暂利用，但必须按 traceId 校验。
- 原始数据不预加载，用户主动展开时才请求。

## 6. 异常与部分数据

| 场景 | 行为 |
|---|---|
| 单个 Trace 文件损坏 | 其他文件继续加载；目录列表返回 `catalogWarnings` |
| schema 主版本不支持 | 返回明确警告，不猜测降级 |
| Trace 缺结束时间 | 标记 partial，不伪造结束时间 |
| 调用缺 TTFT | 显示“未知”，不复制 generationMs |
| 缺少父子证据 | 关系显示“未知”，仅用时间重叠表达并行 |
| 会话目录消失 | 该 Session 不展示；保留只读错误日志 |
| 页面解析失败 | 显示错误态与重试，不显示空数据态 |

## 7. 性能与并发

- 文件扫描和解析在服务启动后异步执行；首次请求可等待扫描完成。
- 单文件解析不阻塞事件循环的 CPU 密集部分；必要时按批 `await` 让出事件循环。
- 500 Call 的 Trace 一次性返回；2000 Call 默认折叠工具调用并虚拟化时间轴行。
- 搜索为客户端纯函数，使用 150ms 防抖；时间轴布局使用 memoized selectors。
- 写入为单 Pi 进程串行队列；读取与写入通过临时文件 + 原子 rename 解耦。
- API 不执行模型调用，不引入网络延迟。

## 8. 进程与部署边界

| 环境 | 启动方式 |
|---|---|
| 开发 | `npm run dev --workspace frontend` + `npm run dev --workspace backend` |
| 生产/本地 | `npm run build` 后 `npm run start --workspace backend`，Fastify 同源托管前端 |
| Pi 扩展 | 通过官方 `--extension` 或全局扩展目录加载 `backend/src/extension/index.ts` |

服务默认监听 `127.0.0.1:8787`。首版不引入 Docker、反向代理、数据库或消息队列。

## 9. 架构质量检查

- M01-M06 名称、API 路径、文件目录和页面路由均有唯一权威来源。
- 不修改 Pi 核心，使用官方 Extension API。
- 只读 API 不暴露任意文件系统查询。
- 页面所有指标由 Trace 数据计算。
- 首版不实现实时推送和上传，后续扩展不需要改变 Trace schema 主版本。
