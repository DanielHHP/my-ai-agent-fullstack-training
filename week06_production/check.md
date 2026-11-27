# PI Agent 交付验收记录

## 1. 验收结论

本期项目已完成并通过最终验收：

- 四个 Docker Compose 服务均健康，四个宿主机健康端点均返回 HTTP 200。
- DeepSeek `deepseek-flash` 的 Gateway 直连、Agent 异步、同步、同步等待超时和 SSE 链路全部通过真实调用。
- Prometheus 的 `gateway`、`agent`、`prometheus` 三个 target 均为 `UP`。
- Grafana 数据源查询正常，四个面板加载，其中 Gateway 请求、Gateway Token 和 Agent 运行数三个面板非零。
- 保留数据卷执行 `docker compose down` 和 `docker compose up -d --build` 后，四服务重新健康并再次完成真实 Agent 调用。
- 26 项自动化测试全部通过，TypeScript 类型检查和生产构建通过。
- Git 跟踪内容、构建上下文和 Agent 镜像环境变量中未发现真实凭据；本地 `.env` 被忽略且权限为 `0600`。

## 2. 验收环境

| 项目 | 版本或值 |
|---|---|
| 验收时间 | 2026-11-28 01:11 CST |
| 操作系统 | macOS 13.7.8，x86_64 |
| Node.js | `24.19.0` |
| npm | `12.2.1` |
| PI | `@earendil-works/pi-coding-agent@1.5.2` |
| Docker Client | `29.10.1` |
| Docker Server | `29.5.2` |
| Docker Compose | `5.8.0` |
| 模型 | DeepSeek `deepseek-flash` |
| 模型协议 | OpenAI 兼容协议，Base URL 为 `https://api.deepseek.com` |

## 3. 启动与健康检查

最终验收执行：

```bash
docker compose down
docker compose up -d --build
```

| 服务 | 状态 | 健康 | 宿主机地址 |
|---|---|---|---|
| `agent` | running | healthy | `127.0.0.1:8080` |
| `gateway` | running | healthy | `127.0.0.1:4000` |
| `grafana` | running | healthy | `127.0.0.1:8765` |
| `prometheus` | running | healthy | `127.0.0.1:9090` |

宿主机探针：

| 端点 | 结果 |
|---|---|
| `http://127.0.0.1:4000/health/liveliness` | HTTP 200 |
| `http://127.0.0.1:8080/health` | HTTP 200 |
| `http://127.0.0.1:9090/-/healthy` | HTTP 200 |
| `http://127.0.0.1:8765/api/health` | HTTP 200，`database=ok` |

## 4. Gateway 与安全边界

通过真实 DeepSeek 请求，返回 `finish_reason=stop`、非空回答；脱敏后的响应统计如下：

```json
{
  "model": "deepseek-flash",
  "finish_reason": "stop",
  "content_length": 8,
  "usage": {
    "prompt_tokens": 38,
    "completion_tokens": 44,
    "total_tokens": 82
  }
}
```

| 检查 | 结果 |
|---|---|
| Gateway 不带鉴权调用模型接口 | HTTP 401 |
| Gateway 不带鉴权访问 `/metrics/` | HTTP 401 |
| Gateway 带鉴权访问 `/metrics/` | HTTP 200，返回 `litellm_*` 指标 |
| Agent `/metrics` | HTTP 200，返回 Prometheus 文本格式 |

## 5. Prometheus Targets

| Job | 健康 | Scrape URL |
|---|---|---|
| `agent` | `UP` | `http://agent:8080/metrics` |
| `gateway` | `UP` | `http://gateway:4000/metrics/` |
| `prometheus` | `UP` | `http://localhost:9090/metrics` |

## 6. 真实 Agent 运行

所有 ID 和指标均为最终镜像重建后的真实结果，未记录模型回答全文或任何凭据。

| 场景 | Run ID | 结果 |
|---|---|---|
| 异步提交 | `d8c25d5c-0f3b-41bf-9dbf-c623744e9c9c` | 首次 HTTP 202，`queued`，空 `output`；查询后 `completed`，回答长度 8，耗时 1,869 ms |
| SSE | `569475dc-e314-416f-9474-861dbe933374` | `completed`，回答长度 120，耗时 1,138 ms |
| 同步等待 | `c80c01b8-dcbf-4314-8f83-fc1bcb792db0` | 等待期间完成，HTTP 200，`completed`，回答长度 8 |
| 同步等待超时 | `ab9d87fb-fec4-4dee-90b5-f2491c0171b2` | 超时返回 HTTP 202，`queued`，空 `output`；后台继续到 `completed`，回答长度 136 |

同步等待超时后，运行未取消，后续查询为 `completed`。

## 7. SSE 验收

SSE 运行 `569475dc-e314-416f-9474-861dbe933374` 的实测结果：

| 检查 | 数量或结果 |
|---|---:|
| `run.snapshot` | 1 |
| `run.status` | 2 |
| `run.delta` | 65 |
| `run.completed` | 1 |
| 唯一递增事件 ID | 68 |
| 使用最后事件 ID 重连后重复旧事件 | 0 |

SSE 支持运行中接入、运行结束后按历史重放，以及通过 `Last-Event-ID` 只重放指定 ID 之后的事件。

## 8. 指标变化

基线在 Gateway 直连调用后、Agent 第一次运行前记录：

| 指标 | 基线 | 最终 |
|---|---:|---:|
| Gateway 请求数 | 1 | 7 |
| Gateway Token 数 | 82 | 1,988 |
| Agent 完成运行数 | 无样本（0） | 4 |
| Agent 耗时观测数 | 无样本（0） | 4 |
| Agent 失败数 | 无样本（0） | 0 |

最终 Gateway 请求数包含 1 次直连、4 次 Agent 调用和 2 次有意执行的无鉴权 401 检查。

最终 PromQL：

```promql
sum(litellm_proxy_total_requests_metric_total)       # 7
sum(litellm_total_tokens_metric_total)               # 1988
sum(agent_runs_total)                                # 4
sum(agent_run_duration_ms_count)                     # 4
sum(agent_runs_total{status="failed"}) or vector(0)  # 0
```

运行结束时：

```text
agent_queue_depth 0
agent_runs_in_flight 0
agent_sse_connections 0
```

## 9. Grafana

- Dashboard：`PI Agent Overview`
- UID：`pi-agent-overview`
- 数据源健康：`OK`
- Gateway Requests：7
- Gateway Tokens：1.99k
- Agent Runs：4
- Agent Failures：0

截图：[docs/evidence/grafana-dashboard.png](./docs/evidence/grafana-dashboard.png)

## 10. 自动化测试

在 `agent/` 目录最终执行：

```bash
npm run typecheck
npm test
npm run build
```

结果：

```text
tests 26
pass 26
fail 0
```

测试覆盖同步、异步、同步超时、SSE 状态/增量/终态/重放、运行存储与恢复、PI 超时与会话释放、指标、敏感错误脱敏、额外请求字段拒绝，以及 4 个执行槽位加 100 个等待槽位、FIFO 调度和第 105 个请求返回 429 的队列边界。

## 11. 容器与安全检查

| 容器 | 运行用户 |
|---|---|
| `agent` | `uid=1000(node)` |
| `gateway` | `uid=10001(litellm)` |
| `grafana` | `uid=472(grafana)` |
| `prometheus` | `uid=65534(nobody)` |

检查结果：

- `.env` 未被 Git 跟踪，已被忽略，文件权限为 `-rw-------`。
- `OPENAI_API_KEY`、`LITELLM_MASTER_KEY`、`GRAFANA_ADMIN_PASSWORD` 的值未出现在 Git 跟踪文件、配置、文档或测试中。
- Agent 镜像环境变量中不包含上述凭据。
- Agent 使用多阶段构建、独立生产依赖层和 `node` 非 root 用户。
- Gateway 依赖通过阿里云 PyPI 镜像安装，模型配置和上游密钥只注入 Gateway。

## 12. 镜像源测速

对相同 3,868,537 字节公共 OCI layer 连续下载 4 轮：

| GHCR 代理 | 平均总耗时 | 平均吞吐 | 冷请求 |
|---|---:|---:|---:|
| `ghcr.1ms.run` | 3.87 秒 | 约 1.02 MB/s | 4.65 秒 |
| `ghcr.nju.edu.cn` | 0.90 秒 | 约 5.89 MB/s | 1.98 秒 |

本轮 `ghcr.nju.edu.cn` 明显更快。Grafana 基础镜像来自 Docker Hub，因此未将其 `FROM` 替换为 GHCR 代理；当前继续使用已验证的 DaoCloud Docker Hub 镜像源。
