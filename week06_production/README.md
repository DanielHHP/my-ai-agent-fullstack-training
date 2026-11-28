# PI Agent 容器化部署与可观测性

本项目使用 Docker Compose 部署四个服务：

| 服务 | 职责 | 默认宿主机地址 |
|---|---|---|
| `gateway` | LiteLLM 模型网关，路由到 DeepSeek | `http://127.0.0.1:4000` |
| `agent` | PI Agent HTTP 服务 | `http://127.0.0.1:8080` |
| `prometheus` | 指标抓取和存储 | `http://127.0.0.1:9090` |
| `grafana` | 指标可视化 | `http://127.0.0.1:8765` |

## 调用关系

```text
Client
  │
  ├─ HTTP/SSE ─► Agent
  │                │
  │                └─ PI SDK ─► LiteLLM Gateway ─► DeepSeek
  │
  └─ Query ─────► Prometheus / Grafana
```

容器之间通过 Compose 服务名访问：

- Agent 调用 `http://gateway:4000`。
- Prometheus 抓取 `gateway:4000/metrics/` 和 `agent:8080/metrics`。
- Grafana 查询 `http://prometheus:9090`。

## 版本

| 组件 | 版本 |
|---|---|
| Node.js | `24.19.0` |
| PI | `@earendil-works/pi-coding-agent@1.5.2` |
| Fastify | `5.12.8` |
| prom-client | `15.1.3` |
| TypeScript | `5.9.3` |
| LiteLLM | `v1.111.0` |
| Prometheus | `v3.16.0` |
| Grafana | `13.3.2` |

## 镜像来源与下载优化

实际构建使用以下固定来源：

| 组件 | 基础镜像或安装源 |
|---|---|
| Gateway | `public.ecr.aws/docker/library/python:3.12-slim`，依赖通过阿里云 PyPI 镜像安装 |
| Agent | `public.ecr.aws/docker/library/node:24.19.0-bookworm-slim`，多阶段构建 |
| Prometheus | `quay.io/prometheus/prometheus:v3.16.0` |
| Grafana | `docker.m.daocloud.io/grafana/grafana:13.3.2`，本地派生镜像加入健康检查工具 |
| BusyBox | `public.ecr.aws/docker/library/busybox:1.37.0-musl` |

Gateway 和 Grafana 均构建为本地固定版本镜像，不依赖运行时从 GHCR 拉取。Grafana 基础镜像来自 Docker Hub，因此 `ghcr.1ms.run` 和 `ghcr.nju.edu.cn` 不能替代当前 Grafana 基础镜像地址。

2026-11-28 在本机对两个 GHCR 代理使用相同的 3,868,537 字节公共 OCI layer 做了 4 轮脱敏下载测试：

| 代理 | 平均总耗时 | 平均吞吐 | 冷请求总耗时 | 结论 |
|---|---:|---:|---:|---|
| `ghcr.1ms.run` | 3.87 秒 | 约 1.02 MB/s | 4.65 秒 | 可用，但当前网络下较慢 |
| `ghcr.nju.edu.cn` | 0.90 秒 | 约 5.89 MB/s | 1.98 秒 | 本轮明显更快，优先尝试 |

代理速度会随网络、缓存和节点变化，使用镜像代理时应校验镜像 digest。上述测速只用于当前环境选源，不改变项目固定的版本标签。

## 最终验收结果

| 检查项 | 实际结果 |
|---|---|
| Docker Compose | 四服务均为 `healthy` |
| 四个宿主机探针 | 全部返回 HTTP 200 |
| Prometheus targets | `gateway`、`agent`、`prometheus` 三个任务均为 `UP` |
| DeepSeek 真实调用 | Gateway 直连和 Agent 链路均返回非空回答 |
| Agent 接口 | 同步、异步、同步超时继续执行和 SSE 均通过 |
| Grafana | 四个面板自动加载，至少三个面板显示非零数据 |
| 自动化测试 | 26 项通过，失败 0 |
| 重建复验 | 保留数据卷执行 `down` 和重新构建后再次通过真实调用 |

完整命令、运行 ID、指标前后值和截图见 [`check.md`](./check.md)。

## 首次配置

在项目根目录复制环境变量模板：

```bash
cp .env.example .env
```

编辑本地 `.env`：

```dotenv
OPENAI_API_KEY=<DeepSeek API Key>
LITELLM_MASTER_KEY=<自定义网关管理密钥>
GRAFANA_ADMIN_PASSWORD=<自定义 Grafana 管理员密码>
```

说明：

- `OPENAI_API_KEY` 是 DeepSeek 的访问密钥，仅注入 `gateway` 容器。
- `LITELLM_MASTER_KEY` 同时用于 Gateway 鉴权、Agent 的 `GATEWAY_API_KEY` 和 Prometheus Bearer token。
- `.env` 已被 `.gitignore` 和构建上下文忽略，不得提交。

## 启动

```bash
docker compose up -d --build
docker compose ps
```

四个服务最终都应显示 `healthy`。

## 健康检查

```bash
curl -fsS http://127.0.0.1:4000/health/liveliness
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:9090/-/healthy
curl -fsS http://127.0.0.1:8765/api/health
```

如果 `8765` 已被占用，在 `.env` 中修改 `GRAFANA_PORT=8766`，并同步替换验收地址。

## Agent API

### 异步运行

```bash
curl -fsS http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{"input":"用一句话说明什么是幂等","tenant":"demo"}'
```

未传 `wait_timeout_ms` 时返回 HTTP 202、`run_id`、当前状态和空 `output`。

### 同步等待

```bash
curl -fsS http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{"input":"用一句话说明什么是幂等","tenant":"demo","wait_timeout_ms":30000}'
```

- 在超时前到达终态：返回 HTTP 200 和最终结果。
- 等待超时：返回 HTTP 202、当前状态、`run_id` 和空 `output`，后台任务继续执行。
- `wait_timeout_ms` 范围是 1 到 120000，且包含排队时间。

### 查询运行

```bash
curl -fsS http://127.0.0.1:8080/v1/runs/<run_id>
```

运行状态：

```text
queued → running → completed
                 ↘ failed
queued ──────────↗ failed
```

### SSE 事件流

```bash
curl -N http://127.0.0.1:8080/v1/runs/<run_id>/events
```

事件类型：

- `run.snapshot`
- `run.status`
- `run.delta`
- `run.completed`
- `run.failed`

心跳每 15 秒发送一次。重连时可携带 `Last-Event-ID`，服务会重放该 ID 之后的事件。

## 并发与队列

| 配置 | 默认值 | 说明 |
|---|---:|---|
| `AGENT_MAX_CONCURRENCY` | 4 | 同时执行的 Agent 任务数 |
| `AGENT_MAX_QUEUE_SIZE` | 100 | 仅统计等待中的任务 |

最多同时存在 4 个执行任务和 100 个等待任务。第 105 个未终态请求返回：

```json
{
  "error": {
    "code": "RUN_QUEUE_FULL",
    "message": "Agent run queue is full"
  }
}
```

被拒绝的请求不会创建运行，也不会访问 Gateway 或 DeepSeek。

## 指标

Agent 指标：

| 指标 | 类型 | 标签 |
|---|---|---|
| `agent_runs_total` | Counter | `status`、`tenant` |
| `agent_run_duration_ms` | Histogram | `tenant` |
| `agent_queue_depth` | Gauge | 无 |
| `agent_runs_in_flight` | Gauge | 无 |
| `agent_sse_connections` | Gauge | 无 |

Gateway 核心指标：

```promql
sum(litellm_proxy_total_requests_metric_total)
sum(litellm_total_tokens_metric_total)
```

验收命令：

```bash
set -a
. ./.env
set +a

curl -fsSL -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  http://127.0.0.1:4000/metrics | rg '^litellm_'

curl -fsS http://127.0.0.1:8080/metrics | rg '^agent_'

curl -fsS 'http://127.0.0.1:9090/api/v1/targets?state=active' \
  | jq -r '.data.activeTargets[]
      | [.labels.job, .health, .scrapeUrl]
      | @tsv'
```

## Dashboard

Grafana 启动时自动加载 `PI Agent Overview`，包含：

1. Gateway Requests
2. Gateway Tokens
3. Agent Runs
4. Agent Failures

访问地址：`http://127.0.0.1:8765/d/pi-agent-overview/pi-agent-overview`。本地验收环境启用了匿名 Viewer，但 Grafana 仍只绑定 `127.0.0.1`；如用于共享环境，应关闭匿名访问并配置正式认证。

## 测试与构建

```bash
cd agent
npm ci
npm run typecheck
npm test
npm run build
```

Agent 镜像：

```bash
OPENAI_API_KEY=placeholder \
LITELLM_MASTER_KEY=placeholder \
GRAFANA_ADMIN_PASSWORD=placeholder \
docker compose build agent
```

工程优化位置：`agent/Dockerfile` 使用多阶段构建、独立生产依赖层和 `node` 非 root 用户；`agent/.dockerignore` 排除宿主 `node_modules`、测试、构建产物和 `.env`。最终镜像包含编译产物与生产依赖，不包含测试、宿主 `node_modules`、`.env` 或凭据。

自动化验收当前结果：26 项测试全部通过，类型检查、单元/集成测试和 TypeScript 构建均成功。

## 重建与停止

保留数据卷重新构建：

```bash
docker compose down
docker compose up -d --build
```

停止全部服务：

```bash
docker compose down
```

删除数据卷会清除 Agent 运行记录、Prometheus 历史和 Grafana 状态，仅在明确需要重置时执行。
