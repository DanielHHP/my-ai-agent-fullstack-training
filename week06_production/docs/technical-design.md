# PI Agent 容器化部署与可观测性技术方案

## 1. 文档信息

| 项目 | 内容 |
|---|---|
| 文档类型 | 技术方案设计 |
| 文档版本 | `1.0` |
| 需求依据 | [项目需求说明](./project-requirements.md) |
| 原始需求 | [飞书文档：AI Agent 全栈工程师训练营-作业六](https://geekbang.feishu.cn/docx/Z7XIdMWqToE4xUxhwRLcpSLcn5d) |
| 整理日期 | 2026-11-27 |
| 当前阶段 | 技术方案已确认，待施工 |

## 2. 设计目标

本方案用于指导当前 `week06_production` 目录从零实现一套四容器 PI Agent 系统，重点解决以下问题：

1. 一个 Agent HTTP 接口如何同时提供同步和异步语义。
2. PI Agent 如何通过 LiteLLM 访问 DeepSeek，并隔离上游密钥。
3. 运行状态、最终回答和流式回答如何统一建模。
4. SSE 如何支持运行中接入、结束后查询、断线重连和事件重放。
5. 如何生成真实的 Agent 与 Gateway 指标，并由 Prometheus 和 Grafana 展示。
6. 如何通过 Docker Compose 一条命令完成构建、启动、健康检查和验收。

## 3. 已确认技术约束

| 项目 | 决策 |
|---|---|
| PI 包与版本 | `@earendil-works/pi-coding-agent@1.5.2`，锁定精确版本 |
| 本机 Node.js | `v24.19.0`；满足 PI 要求的 `>=22.19.0` |
| 本机 Docker | `29.10.1` |
| 本机 Docker Compose | `v5.8.0` |
| 上游模型 | DeepSeek |
| 上游 Base URL | `https://api.deepseek.com` |
| 上游模型 ID | `deepseek-flash` |
| 上游协议 | OpenAI Chat Completions 兼容 |
| 上游密钥变量 | `OPENAI_API_KEY`，只注入 Gateway |
| Agent 调 Gateway 凭据 | `GATEWAY_API_KEY`，值来自 `LITELLM_MASTER_KEY` |
| Agent 接口模式 | 同时支持同步等待和异步返回 |
| 内部执行模式 | 所有运行统一提交为后台异步任务 |
| SSE | 本期必做 |
| 数据存储 | 不引入 Postgres 或消息队列，使用文件持久化和单实例内存任务调度 |

## 4. 非目标

- 不建设跨主机集群、多副本或高可用部署。
- 不建设用户登录、租户权限和数据访问控制。
- 不建设可视化 Web 前端。
- 不保证 Agent 容器重启后继续执行已经开始的 Agent 运行。
- 不对 DeepSeek 的上游可靠性做重试兜底；失败状态如实记录。

## 5. 总体架构

```text
                        宿主机 127.0.0.1
          ┌───────────┬────────────┬────────────┬────────────┐
          │ :4000     │ :8080      │ :9090      │ :8765      │
          ▼           ▼            ▼            ▼            │
      ┌────────┐  ┌─────────┐  ┌────────────┐  ┌──────────┐ │
      │Gateway │  │ Agent   │  │ Prometheus │  │ Grafana  │ │
      │LiteLLM │◄─│Fastify  │  │            │◄─│          │ │
      └───┬────┘  └────┬────┘  └─────┬──────┘  └──────────┘ │
          │            │             │                       │
          │            │ scrape      │ scrape                │
          │            └─────────────┘                       │
          │                                                  │
          ▼                                                  │
  api.deepseek.com                                          │
                                                             │
      └──────────────── Compose Network ────────────────────┘
```

调用关系：

```text
Client
  │
  ├─ POST /v1/runs ───────────────► Agent
  │                                  │
  │                                  ├─ 创建并持久化运行
  │                                  ├─ 提交后台任务
  │                                  │
  │                                  └─ PI SDK
  │                                       │ OpenAI-compatible
  │                                       ▼
  │                                    LiteLLM
  │                                       │ HTTPS
  │                                       ▼
  │                                   DeepSeek
  │
  ├─ GET /v1/runs/{id} ───────────► Agent 运行存储
  │
  └─ GET /v1/runs/{id}/events ────► Agent SSE 事件流
```

Prometheus 抓取 `gateway:4000/metrics`、`agent:8080/metrics` 和 `localhost:9090`。Grafana 通过 `http://prometheus:9090` 查询指标。

## 6. 核心技术决策

### 6.1 Agent 采用 PI SDK，不使用 CLI 子进程作为主集成方式

选择 `@earendil-works/pi-coding-agent` 的进程内 SDK：

- `createAgentSession()` 可直接创建独立 Agent 会话。
- `session.subscribe()` 可取得文本增量、消息完成和运行结束事件。
- `session.prompt()` 返回的 Promise 可在后台任务中等待。
- 相比 RPC 模式，不需要额外管理 PI 子进程、JSONL 管道和进程崩溃恢复。
- 与 Node.js `v24.19.0` 和 PI `1.5.2` 的原生集成路径一致。

RPC 模式保留为备选方案，仅当后续需要进程隔离或跨语言调用时再切换。

### 6.2 每个运行使用独立 PI 会话

每次 `run` 创建新的 `AgentSession`，使用 `SessionManager.inMemory()`：

- 避免不同请求或租户之间共享对话上下文。
- Agent 自己的运行记录负责持久化输入、状态、回答和事件。
- 运行结束或失败后调用 `session.dispose()`，释放事件监听和模型资源。
- 本期不实现同一 `tenant` 的多轮会话延续。

### 6.3 HTTP 同步/异步共用同一后台任务

`POST /v1/runs` 无论同步还是异步，都先创建运行并提交后台任务：

```text
POST /v1/runs
  │
  ├─ 无 wait_timeout_ms ──► 立即返回 202
  │
  └─ 有 wait_timeout_ms
       ├─ 到期前达到终态 ──► 返回 200 + 终态结果
       └─ 到达等待上限 ────► 返回 202 + 当前状态 + 空 output
```

等待超时只停止 HTTP 请求等待，不取消后台 Agent 运行。客户端之后仍可通过运行查询和 SSE 继续获取结果。

### 6.4 运行数据采用文件存储

不引入数据库。每次运行使用一个目录：

```text
/data/runs/<run_id>/
├── run.json
└── events.jsonl
```

`run.json` 保存当前快照；`events.jsonl` 按顺序保存可重放的 SSE 事件。该方案满足四容器和单机验收要求，也为后续替换为数据库保留清晰边界。

## 7. 技术栈与工程结构

### 7.1 推荐技术栈

| 层 | 选型 |
|---|---|
| Agent 运行时 | Node.js 24.19.0 + TypeScript |
| HTTP 服务 | Fastify |
| Agent SDK | `@earendil-works/pi-coding-agent@1.5.2` |
| 指标 | `prom-client` |
| 测试 | Node.js Test Runner 或 Vitest |
| 模型网关 | LiteLLM |
| 指标系统 | Prometheus |
| 可视化 | Grafana |
| 编排 | Docker Compose |

### 7.2 推荐目录

```text
week06_production/
├── agent/
│   ├── src/
│   │   ├── server.ts
│   │   ├── config.ts
│   │   ├── pi/
│   │   │   ├── runtime.ts
│   │   │   └── event-mapper.ts
│   │   ├── runs/
│   │   │   ├── manager.ts
│   │   │   ├── store.ts
│   │   │   ├── queue.ts
│   │   │   └── events.ts
│   │   ├── routes/
│   │   │   ├── health.ts
│   │   │   ├── runs.ts
│   │   │   ├── events.ts
│   │   │   └── metrics.ts
│   │   └── observability/
│   │       └── metrics.ts
│   ├── test/
│   ├── package.json
│   ├── package-lock.json
│   └── Dockerfile
├── config/
│   ├── litellm/
│   │   └── config.yaml
│   ├── pi/
│   │   └── models.json
│   ├── prometheus/
│   │   ├── prometheus.yml
│   │   └── entrypoint.sh
│   └── grafana/
│       ├── provisioning/
│       │   ├── datasources/
│       │   └── dashboards/
│       └── dashboards/
├── docs/
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
└── check.md
```

## 8. PI 模型配置

### 8.1 PI 到 LiteLLM 的逻辑关系

```text
PI provider: litellm
PI model: deepseek-flash
PI base URL: http://gateway:4000/v1
PI API key: $GATEWAY_API_KEY
```

推荐 `models.json`：

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "litellm": {
      "name": "LiteLLM Gateway",
      "baseUrl": "http://gateway:4000/v1",
      "api": "openai-completions",
      "apiKey": "$GATEWAY_API_KEY",
      "authHeader": true,
      "models": [
        {
          "id": "deepseek-flash",
          "name": "DeepSeek Flash via LiteLLM",
          "input": ["text"],
          "samplingParams": {
            "temperature": 0.2
          }
        }
      ]
    }
  }
}
```

实现时通过 `ModelRuntime.create()` 加载该配置，并显式选择 `litellm/deepseek-flash`。不直接从 Agent 访问 DeepSeek，也不把 `OPENAI_API_KEY` 注入 Agent。

### 8.2 PI 会话配置

每次运行的建议配置：

| 参数 | 值 |
|---|---|
| `cwd` | `/workspace` |
| `model` | `litellm/deepseek-flash` |
| `thinkingLevel` | `off`，除非确认 `deepseek-flash` 的 thinking 协议 |
| `noTools` | `"all"`，默认关闭文件、Bash 等工具 |
| `sessionManager` | `SessionManager.inMemory()` |
| 系统提示词 | 固定简短提示词，或使用 PI 默认提示词 |

工具是否开启是当前尚未确认的产品决策。默认关闭可以避免外部输入在 Agent 容器内执行文件或命令操作。

## 9. LiteLLM Gateway 设计

### 9.1 模型配置

逻辑模型名固定为 `deepseek-flash`，上游配置为 OpenAI 兼容模式：

```yaml
model_list:
  - model_name: deepseek-flash
    litellm_params:
      model: openai/deepseek-flash
      api_base: https://api.deepseek.com
      api_key: os.environ/OPENAI_API_KEY
```

`OPENAI_API_KEY` 只作为 `gateway` 服务环境变量存在。Agent 使用独立的 `GATEWAY_API_KEY`。

### 9.2 鉴权

- Gateway 管理密钥由 `LITELLM_MASTER_KEY` 提供。
- Agent 的 `GATEWAY_API_KEY` 由 Compose 映射为同一个值。
- Prometheus 使用同一个 Gateway 凭据抓取 `/metrics`。
- 若配置 `LITELLM_VIRTUAL_KEY`，其值必须与 master key 相同。

### 9.3 健康与指标

| 功能 | 设计 |
|---|---|
| 存活检查 | `GET /health/liveliness` |
| 模型调用 | `POST /v1/chat/completions` |
| 指标 | `GET /metrics` |
| 指标鉴权 | Bearer token |
| 指标类型 | 真实的 `litellm_*` 指标 |

接受验收前先直连 Gateway 发起一次模型请求，确认回答非空并产生 Gateway 指标。实际指标名和 PromQL 必须在实现后从 `/metrics` 与 Prometheus 查询结果中确认，不能仅按猜测写死。

## 10. Agent HTTP 接口设计

### 10.1 运行对象

统一运行对象：

```json
{
  "run_id": "uuid",
  "tenant": "demo",
  "status": "queued",
  "output": "",
  "error": null,
  "created_at": "2026-11-27T10:00:00.000Z",
  "started_at": null,
  "finished_at": null,
  "duration_ms": null,
  "events_url": "/v1/runs/uuid/events"
}
```

状态取值：

| 状态 | 含义 |
|---|---|
| `queued` | 已持久化，等待执行 |
| `running` | PI Agent 正在执行 |
| `completed` | 成功完成，`output` 非空 |
| `failed` | 执行失败或中断，`error` 非空 |

### 10.2 `GET /health`

成功响应：

```http
HTTP/1.1 200 OK
Content-Type: application/json
```

```json
{
  "status": "ok"
}
```

健康检查不触发模型请求。可额外检查数据目录是否可写。

### 10.3 `POST /v1/runs`

请求：

```json
{
  "input": "用一句话说明什么是幂等",
  "tenant": "demo",
  "wait_timeout_ms": 30000
}
```

字段：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `input` | string | 是 | 用户输入，去除首尾空白后不能为空 |
| `tenant` | string | 是 | 租户标识，用于记录和指标标签 |
| `wait_timeout_ms` | integer | 否 | 同步等待上限；未传时立即异步返回 |

响应判断：

| 场景 | HTTP | `status` | `output` |
|---|---:|---|---|
| 未传等待超时 | 202 | `queued` 或 `running` | `""` |
| 等待超时前完成 | 200 | `completed` | 最终回答 |
| 等待超时前失败 | 200 | `failed` | `""` |
| 等待超时后仍未完成 | 202 | 当前状态 | `""` |
| 参数非法 | 400 | 不适用 | 不适用 |

等待超时只影响本次响应，不调用 `session.abort()`。

### 10.4 `GET /v1/runs/{run_id}`

- 存在：返回 HTTP 200 和最新运行对象。
- 不存在：返回 HTTP 404，JSON 错误体。
- 未完成：返回当前 `queued` 或 `running` 状态。
- 完成：返回 `completed` 和非空 `output`。
- 失败：返回 `failed` 和安全化错误信息。

### 10.5 `GET /v1/runs/{run_id}/events`

SSE 响应头：

```http
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```

这是 Agent 自己提供的事件协议，不直接透传 PI RPC JSONL。

## 11. 后台运行流程

### 11.1 状态机

```text
                 ┌──────────┐
POST /v1/runs ──►│  queued  │
                 └────┬─────┘
                      │ worker 取任务
                      ▼
                 ┌──────────┐
                 │ running  │
                 └──┬────┬──┘
                    │    │
               成功 │    │ 异常 / 超时 / 中断
                    ▼    ▼
             ┌──────────┐ ┌────────┐
             │completed │ │ failed │
             └──────────┘ └────────┘
```

`completed` 和 `failed` 为终态，不允许再次转换。

### 11.2 执行步骤

1. 校验请求，生成 `run_id`，写入 `queued` 快照。
2. 写入 `run.status=queued` 事件。
3. 后台 worker 获取任务，更新为 `running`。
4. 创建独立 `AgentSession`。
5. 在调用 `prompt()` 前注册 PI 事件监听。
6. 调用 `session.prompt(input)`，等待完成。
7. 将 PI `message_update.text_delta` 转为 `run.delta` 事件。
8. 保存 `message_end` 的权威回答、Token 使用量等元数据。
9. `agent_settled` 或 `prompt()` 正常完成后，更新为 `completed`。
10. 异常、运行超时或中断时更新为 `failed`。
11. 释放 PI 会话并记录耗时。

### 11.3 并发与队列

- 单进程 FIFO 队列。
- 默认最大并发运行数 4，可通过 `AGENT_MAX_CONCURRENCY` 调整。
- 默认队列上限 100，可通过 `AGENT_MAX_QUEUE_SIZE` 调整。
- 队列容量只统计 `queued` 任务，不包含正在 `running` 的任务。
- 默认总接纳容量为 4 个执行中任务加 100 个等待任务，即最多同时存在 104 个未终态运行。
- 有空闲执行槽位时，新任务直接进入执行，不占用队列容量。
- 4 个执行槽位已满但队列未满时，新任务进入 FIFO 队列。
- 4 个执行槽位和 100 个等待位置均满时，第 105 个未终态请求直接返回 HTTP 429，错误码为 `RUN_QUEUE_FULL`。
- 接纳检查必须在创建运行记录前完成；被拒绝的请求不生成 `run_id`、不写运行记录、不产生 SSE 事件，也不调用 Gateway 或 DeepSeek。
- 并发任务完成时，worker 按 FIFO 顺序取出下一个等待任务。
- 队列接纳检查和并发计数更新必须使用同一临界区，避免并发请求突破容量上限。
- `wait_timeout_ms` 从运行被接纳后开始计时，包含排队时间和执行时间。
- 每个运行拥有独立 PI 会话，避免上下文串扰。

### 11.4 超时

两类超时严格区分：

| 超时 | 作用 | 是否取消任务 |
|---|---|---|
| `wait_timeout_ms` | 控制本次 POST 同步等待时长 | 否 |
| `AGENT_RUN_TIMEOUT_MS` | 控制后台 Agent 最长执行时长 | 是，达到后中止会话并标记 `failed` |

建议后台运行超时默认 300000 毫秒。

### 11.5 重启恢复

服务启动时扫描运行目录：

- `queued`：重新加入队列。
- `running`：无法安全续跑，标记为 `failed`，错误为进程重启导致中断。
- `completed` / `failed`：保持不变。

不自动重放 `running` 任务，避免再次调用付费模型和产生重复结果。

## 12. SSE 详细设计

### 12.1 为什么可以在本期实现

PI SDK 的会话事件已提供需要的原始信息：

- `message_update.assistantMessageEvent.type=text_delta`：回答增量。
- `message_update.usage`：累计 Token 使用量。
- `message_end`：完整、权威的助手消息。
- `agent_settled`：PI 不会继续自动执行，可作为最终完成信号。

Agent 只需在 PI 事件与自己的持久化事件之间做一层稳定映射，不依赖 UI 或终端格式。

### 12.2 SSE 事件协议

| 事件名 | 触发时机 | 关键数据 |
|---|---|---|
| `run.snapshot` | 建立连接后立即发送 | 当前完整运行对象 |
| `run.status` | `queued`、`running`、`completed`、`failed` 状态变化 | `status`、时间戳 |
| `run.delta` | PI 产生文本增量 | `content_index`、`delta` |
| `run.completed` | 成功终态 | `output`、`duration_ms`、`usage` |
| `run.failed` | 失败终态 | `error`、`duration_ms` |

每条带 ID 的事件格式：

```text
id: 12
event: run.delta
data: {"content_index":0,"delta":"幂等是指"}

```

心跳使用 SSE 注释帧：

```text
: heartbeat 2026-11-27T10:00:15.000Z

```

心跳默认每 15 秒一次。

### 12.3 接入与重放语义

1. 连接后读取运行，不存在则返回 HTTP 404 JSON。
2. 设置 SSE 响应头。
3. 先发送 `run.snapshot`。
4. 运行已处于终态时，发送快照后关闭连接。
5. 运行未终止时，订阅后续事件。
6. 浏览器携带 `Last-Event-ID` 重连时，重放该 ID 之后的事件。
7. 未提供 `Last-Event-ID` 时不重放历史增量，只发送快照和后续实时事件。

为避免“快照读取”和“开始订阅”之间丢失事件，应先注册内存事件监听并缓冲，再读取快照、发送快照，最后消费缓冲事件。

### 12.4 顺序、持久化与可靠性

- 每个运行维护单调递增的 `seq`。
- 事件先持久化到 `events.jsonl`，再广播给 SSE 客户端。
- 断线重连按 ID 重放，语义为至少一次；客户端按事件 ID 去重。
- 客户端断开只移除订阅，不中止后台运行。
- 写入失败应记录日志并让本次运行失败，避免出现无法查询的真实回答。
- 长连接需要处理 Node.js 背压；写入缓冲区持续不可消费时关闭该订阅。
- 建议设置最大 SSE 连接限制，防止单机资源耗尽。

### 12.5 SSE 验收

异步发起运行后立即连接：

```bash
curl -N http://127.0.0.1:8080/v1/runs/<run_id>/events
```

通过条件：

1. 能收到 `run.snapshot`。
2. 能收到状态变化。
3. 至少收到一个 `run.delta`。
4. 最终收到 `run.completed`，其中回答非空。
5. 运行结束后重新连接，仍能收到终态快照。
6. 携带 `Last-Event-ID` 重连时，不重复发送更早的事件。

## 13. 指标设计

### 13.1 Agent 指标

| 指标 | 类型 | 标签 | 含义 |
|---|---|---|---|
| `agent_runs_total` | Counter | `status`、`tenant` | 运行最终状态计数 |
| `agent_run_duration_ms` | Histogram | `tenant` | 从进入 `running` 到终态的耗时 |
| `agent_queue_depth` | Gauge | 无 | 当前等待任务数 |
| `agent_runs_in_flight` | Gauge | 无 | 当前执行任务数 |
| `agent_sse_connections` | Gauge | 无 | 当前 SSE 连接数 |

建议耗时桶：

```text
[100, 500, 1000, 2500, 5000, 10000, 30000, 60000, 120000, 300000]
```

所有指标使用毫秒。不得把 `run_id` 放入标签，避免高基数。

### 13.2 Gateway 指标

必须从实际 LiteLLM `/metrics` 响应确认以下指标：

- 请求数或请求速率。
- Prompt / completion Token 数量。
- Token 成本或可推导成本的数据。

实现后以真实指标名更新 Dashboard 和 README，不根据旧版本名称直接假设。

### 13.3 Prometheus 配置

三个 scrape job：

| Job | Target | 鉴权 |
|---|---|---|
| `gateway` | `gateway:4000/metrics` | `bearer_token_file` |
| `agent` | `agent:8080/metrics` | 无 |
| `prometheus` | `localhost:9090` | 无 |

统一 15 秒抓取间隔。Gateway token 由 Prometheus 启动脚本从 `LITELLM_MASTER_KEY` 写入 `/tmp/prometheus/gateway-token`，权限建议 `0600`，Prometheus 配置只读取该文件。

### 13.4 Grafana Dashboard

固定数据源 UID，通过 provisioning 自动加载：

| 面板 | 查询方向 |
|---|---|
| Gateway 请求数 | `increase(<真实 gateway 请求计数指标>[$__range])` |
| Gateway Token / 成本 | 按实际指标选择 Token 增量或成本增量 |
| Agent 运行数 | 按 `status`、`tenant` 聚合 `agent_runs_total` |
| Agent 耗时 / 错误 | `agent_run_duration_ms` 的均值、P95 或失败计数 |

验收请求后至少两个面板显示非零数据。

## 14. Docker Compose 设计

### 14.1 本期镜像配置范围

Docker 镜像配置属于本期施工范围，具体包括：

| 镜像 | 本期工作 |
|---|---|
| Agent 自建镜像 | 编写多阶段 Dockerfile；先执行 `npm ci` 并构建 TypeScript，再生成运行镜像；使用非 root 用户；排除宿主 `node_modules`、`.env` 和凭据文件 |
| LiteLLM | 使用固定版本 `litellm[proxy]==1.111.0` 在 Python 3.12 镜像中自建；依赖通过阿里云 PyPI 镜像安装；以只读方式挂载模型配置；通过环境变量注入密钥 |
| Prometheus | 使用固定版本镜像；提供配置和 token 初始化 entrypoint；必要时构建仅包含启动脚本的最小派生镜像 |
| Grafana | 基于固定版本 Docker Hub 镜像派生本地镜像，加入静态 BusyBox `wget` 用于健康检查；挂载 provisioning、Dashboard 和持久化目录 |

本期不包含：

- 推送镜像到公共或私有镜像仓库。
- 生产环境镜像签名、SBOM 扫描和发布流水线。
- 多架构镜像构建与发布。
- Kubernetes 镜像部署清单。

镜像相关验收：

1. Agent 镜像可重复构建，构建日志中不出现密钥。
2. 源码变更不重复下载全部依赖，依赖层缓存可复用。
3. 宿主 `node_modules`、`.env` 和凭据文件不进入构建上下文。
4. Agent 以非 root 用户运行。
5. 所有第三方镜像使用明确版本标签或 digest。
6. 容器重建后配置、数据卷和健康状态符合验收要求。

### 14.2 服务与端口

| 服务 | 容器端口 | 宿主机绑定 | 变量 |
|---|---:|---|---|
| `gateway` | 4000 | `127.0.0.1` | `GATEWAY_PORT` |
| `agent` | 8080 | `127.0.0.1` | `AGENT_PORT` |
| `prometheus` | 9090 | `127.0.0.1` | `PROMETHEUS_PORT` |
| `grafana` | 8765 | `127.0.0.1` | `GRAFANA_PORT` |

### 14.3 网络与启动顺序

四个服务加入同一 Compose 网络：

```text
gateway healthy
  └─► agent healthy
        └─► prometheus healthy
              └─► grafana healthy
```

Prometheus 同时依赖健康后的 Gateway 和 Agent。Grafana 依赖健康后的 Prometheus，并保留初始化窗口。

### 14.4 健康检查

| 服务 | 健康检查 |
|---|---|
| Gateway | `GET http://localhost:4000/health/liveliness` |
| Agent | `GET http://localhost:8080/health` |
| Prometheus | `GET http://localhost:9090/-/healthy` |
| Grafana | `GET http://localhost:8765/api/health`，并确认 `database=ok` |

Agent 健康检查优先使用 Node 自带 `fetch`，避免为了 `curl` 额外扩大镜像。

### 14.5 数据卷

| 卷 | 容器路径 | 用途 |
|---|---|---|
| `agent_data` | `/data` | 运行记录和 SSE 事件 |
| `prometheus_data` | `/prometheus` | Prometheus 历史数据 |
| `grafana_data` | `/var/lib/grafana` | Grafana 数据和状态 |

### 14.6 镜像版本

LiteLLM、Prometheus、Grafana 镜像必须锁定经过验证的版本标签或 digest，禁止使用浮动 `latest`。最终版本写入 README。

### 14.7 镜像下载源落地

实际使用的固定来源为：

- Agent：`public.ecr.aws/docker/library/node:24.19.0-bookworm-slim`。
- Gateway：`public.ecr.aws/docker/library/python:3.12-slim`，PyPI 使用 `https://mirrors.aliyun.com/pypi/simple/`。
- Prometheus：`quay.io/prometheus/prometheus:v3.16.0`。
- Grafana：`docker.m.daocloud.io/grafana/grafana:13.3.2`。
- Grafana 健康检查工具：`public.ecr.aws/docker/library/busybox:1.37.0-musl`。

本地曾评估两个 GHCR 代理。使用相同公共 OCI layer（3,868,537 字节）连续下载 4 轮，`ghcr.nju.edu.cn` 平均约 0.90 秒、5.89 MB/s，`ghcr.1ms.run` 平均约 3.87 秒、1.02 MB/s；本轮优先选择前者。该结果只代表当前网络，后续使用 GHCR 时应重新测速并校验 digest。

Grafana 基础镜像来自 Docker Hub，GHCR 代理不适用于该镜像。Gateway 使用本地自建固定版本镜像，从而避免 GHCR 图片拉取阻塞构建。

## 15. 配置与密钥设计

### 15.1 `.env.example`

建议变量：

```dotenv
GATEWAY_PORT=4000
AGENT_PORT=8080
PROMETHEUS_PORT=9090
GRAFANA_PORT=8765

OPENAI_API_KEY=replace-with-deepseek-key
LITELLM_MASTER_KEY=replace-with-gateway-master-key

GRAFANA_ADMIN_PASSWORD=replace-with-admin-password

PI_MODEL_PROVIDER=litellm
PI_MODEL_ID=deepseek-flash
PI_MAX_OUTPUT_TOKENS=2048
PI_TEMPERATURE=0.2

AGENT_MAX_CONCURRENCY=4
AGENT_MAX_QUEUE_SIZE=100
AGENT_WAIT_TIMEOUT_MAX_MS=120000
AGENT_RUN_TIMEOUT_MS=300000
```

实际 `.env` 中：

- `OPENAI_API_KEY` 必须配置为 DeepSeek 密钥。
- `GATEWAY_API_KEY` 不单独填写，由 Compose 使用 `${LITELLM_MASTER_KEY}` 注入 Agent。
- 不应提交任何真实值。

### 15.2 密钥隔离

| 容器 | 可访问密钥 |
|---|---|
| Gateway | `OPENAI_API_KEY`、`LITELLM_MASTER_KEY` |
| Agent | `GATEWAY_API_KEY` |
| Prometheus | Gateway Bearer token |
| Grafana | Grafana 管理员密码 |

安全措施：

- 宿主机端口默认只绑定 `127.0.0.1`。
- `.env` 和本地凭据文件同时加入 `.gitignore` 与 `.dockerignore`。
- 日志不得打印请求头、环境变量或上游错误中的敏感字段。
- Agent 镜像使用多阶段构建和非 root 用户运行。
- 验收记录只保留变量名、配置关系、脱敏后的响应和结论。

## 16. 错误处理

| 场景 | 运行状态 | HTTP / SSE 行为 |
|---|---|---|
| JSON 或字段非法 | 不创建运行 | HTTP 400 |
| 队列已满 | 不创建运行 | HTTP 429，`code="RUN_QUEUE_FULL"` |
| 未知 `run_id` | 不适用 | HTTP 404 |
| 同步等待超时 | 保持 `queued/running` | HTTP 202，`output=""` |
| 上游鉴权失败 | `failed` | 查询返回 `failed`；SSE 发 `run.failed` |
| 上游限流或服务错误 | `failed` | 保存安全化错误摘要 |
| PI 未返回回答 | `failed` | `output=""`，错误说明空回答 |
| 后台运行超时 | `failed` | 中止 PI 会话 |
| Agent 进程重启 | 原 `running` 变 `failed` | SSE 发 `run.failed` |
| SSE 客户端断开 | 运行不变 | 仅移除订阅者 |

错误体建议：

```json
{
  "error": {
    "code": "RUN_NOT_FOUND",
    "message": "Run not found"
  }
}
```

## 17. 测试策略

### 17.1 单元测试

- 请求参数校验。
- `queued → running → completed/failed` 状态转换。
- 同步等待在完成前返回和完成后返回。
- 等待超时不取消任务。
- 运行对象原子写入和读取。
- 事件序号单调递增。
- Last-Event-ID 重放边界。
- 指标标签和终态计数。

### 17.2 集成测试

- 启动 Fake Gateway，验证 Agent 到 Gateway 的鉴权和模型请求。
- 启动真实 Gateway 和 DeepSeek，验证非空回答。
- 验证异步 POST、查询、SSE 三条路径指向同一运行。
- 验证 SSE 在运行中连接、终态后连接和带 Last-Event-ID 重连。
- 验证 Agent 重启后 `queued` 恢复、`running` 标记失败。

### 17.3 端到端验收

1. `docker compose up -d --build`。
2. 四容器健康，四探针返回 200。
3. Gateway 直连返回非空回答。
4. 三个 Prometheus target 为 `UP`。
5. 记录 Gateway 请求数和 Agent 运行数基线。
6. 通过 Agent 发起真实请求。
7. 异步模式下通过查询和 SSE 观察至 `completed`。
8. Gateway 与 Agent 指标均增长。
9. Grafana 至少两个面板显示非零数据并截图。
10. `docker compose down` 后重新启动，保留数据卷并复验。

## 18. 需求验收映射

| 验收项 | 技术设计对应 |
|---|---|
| 四容器健康 | Compose 服务、健康检查、启动依赖 |
| Gateway 到 DeepSeek | LiteLLM 模型配置、`OPENAI_API_KEY` 隔离 |
| Agent 经 Gateway 调用 | PI `models.json` 指向 `gateway:4000/v1` |
| 同步/异步调用 | 统一后台任务、`wait_timeout_ms` |
| 运行查询 | `/v1/runs/{run_id}` 和持久化快照 |
| SSE | PI 事件映射、SSE 事件存储、重连和重放 |
| Agent 指标 | `agent_runs_total`、`agent_run_duration_ms` 等 |
| Gateway 指标 | LiteLLM `/metrics`、Prometheus Bearer token |
| Prometheus 三 target | 三个 scrape job |
| Grafana 四面板 | provisioning 数据源和 Dashboard |
| 重建复验 | 数据卷、恢复逻辑和验收步骤 |

## 19. 实施顺序

1. 建立 TypeScript Agent 工程，锁定 Node、PI 和依赖版本。
2. 编写 PI `models.json`、请求校验、运行对象和文件存储。
3. 实现后台队列、PI SDK 调用、状态机和运行查询。
4. 实现同步/异步 `POST /v1/runs` 语义。
5. 实现 SSE 事件持久化、实时广播、心跳和 Last-Event-ID 重放。
6. 接入 `prom-client` 并编写测试。
7. 配置 LiteLLM、Prometheus、Grafana。
8. 完成 Compose、健康检查、卷、密钥隔离和启动顺序。
9. 执行真实链路验收，补 README、check.md 和 Grafana 截图。
10. 停止并重建，完成最终复验。

## 20. 设计确认状态

此前需要确认的事项均已形成明确决策：

| 编号 | 已确认决策 |
|---|---|
| D-01 | 同步等待字段使用 `wait_timeout_ms`，单位毫秒，范围 1 到 120000 |
| D-02 | 未传 `wait_timeout_ms` 时异步返回 202；超时未完成时返回 202、当前状态和空 `output`；等待期间完成时返回 200 和终态 |
| D-03 | PI 本期关闭 Bash、文件读写、编辑等全部 Agent 工具 |
| D-04 | 每次运行使用独立内存会话，不同 `tenant` 不共享上下文 |
| D-05 | SSE 采用 `run.snapshot`、`run.status`、`run.delta`、`run.completed`、`run.failed`，支持 Last-Event-ID |
| D-06 | 后台运行超时默认 300 秒 |
| D-07 | Agent 重启时，原 `running` 任务标记失败，不自动重试 |
| D-08 | 模型温度 0.2，最大输出 2048 Token，参数可配置 |
| D-09 | Docker 镜像配置纳入本期施工，包括 Agent Dockerfile、非 root/多阶段构建、第三方镜像版本锁定和配置挂载 |

当前没有阻塞工程实现的待确认项。技术方案已作为本期施工基线，具体执行顺序和工作包见[施工任务拆解计划](./implementation-plan.md)。
