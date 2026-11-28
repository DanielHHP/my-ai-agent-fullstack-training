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

### 1.1 飞书作业要求核对

| 范围 | 作业要求 | 当前实现 | 证据位置 |
|---|---|---|---|
| A. LiteLLM 网关 | 固定镜像、只读配置、逻辑模型、厂商密钥隔离、健康/模型/指标接口 | 本地固定版本镜像；配置只读挂载；`OPENAI_API_KEY` 只注入 Gateway；三个接口均验证 | 第 4 节、第 5 节、第 12 节 |
| B. PI Agent | Node/PI 版本锁定、多阶段缓存、HTTP API、同步/异步、查询、指标 | Node `24.19.0`、PI `1.5.2`、`package-lock.json`、非 root 镜像；同步/异步/查询/SSE/指标均已完成 | 第 6 至 8 节、第 11 节 |
| C. Prometheus 与 Grafana | 三目标、Bearer token、持久化、四面板和真实数据 | 三个 target 均为 `UP`；Bearer token 文件模式受限；Prometheus/Grafana 数据卷持久化；四个面板加载 | 第 5 节、第 8 节、第 9 节 |
| D. Compose 编排 | 四服务、端口、健康检查、启动顺序、环境模板和忽略规则 | 四服务均绑定 `127.0.0.1`；健康依赖顺序正确；环境模板与三份 `.dockerignore` 齐全 | 第 3 节、第 12 节 |
| E. 可复现与交付 | README、安全检查、工程优化、重建复验 | README 包含运行和验收命令；使用多阶段构建、非 root 用户；完成保留数据卷重建复验 | 第 10 至 13 节 |

当前项目未发现飞书作业要求的必验功能缺失。`check.md` 仅补充复现命令和提交清单映射，不改变既有真实验收结论。

## 2. 验收环境与配置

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

首次复现时，在 Compose 文件所在目录准备本地配置：

```bash
cp .env.example .env
chmod 600 .env
```

编辑 `.env`，填入 `OPENAI_API_KEY`、`LITELLM_MASTER_KEY` 和 `GRAFANA_ADMIN_PASSWORD`。不要把 `.env` 或真实值复制到验收材料中。

检查 Compose 能识别四个服务：

```bash
docker compose config --services
```

实际输出：

```text
gateway
agent
prometheus
grafana
```

后续验收命令默认在项目根目录执行，并使用默认端口。

## 3. 启动与健康检查

最终验收执行：

```bash
docker compose down
docker compose up -d --build
docker compose ps
```

检查四个宿主机入口：

```bash
for url in \
  http://127.0.0.1:4000/health/liveliness \
  http://127.0.0.1:8080/health \
  http://127.0.0.1:9090/-/healthy \
  http://127.0.0.1:8765/api/health
do
  curl -fsS --max-time 10 -o /dev/null \
    -w "$url http=%{http_code}\n" "$url"
done

curl -fsS http://127.0.0.1:8765/api/health | jq .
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

先加载本地网关凭据并验证真实模型调用：

```bash
set -a
. ./.env
set +a

curl -fsS --max-time 120 \
  http://127.0.0.1:4000/v1/chat/completions \
  -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "deepseek-flash",
    "messages": [
      {"role": "user", "content": "请只回答：最终网关验收通过"}
    ],
    "max_tokens": 64,
    "stream": false
  }' \
  | jq '{
      model,
      finish_reason: .choices[0].finish_reason,
      content_length: (.choices[0].message.content | length),
      usage
    }'
```

读取 Gateway 指标。LiteLLM 会把 `/metrics` 重定向到 `/metrics/`，因此使用 `curl -L`：

```bash
curl -fsSL --max-time 10 \
  -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  http://127.0.0.1:4000/metrics \
  | rg '^litellm_' | head

curl -fsS http://127.0.0.1:8080/metrics \
  | rg '^agent_'
```

验证无凭据请求被拒绝：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' \
  http://127.0.0.1:4000/v1/models

curl -sS -o /dev/null -w '%{http_code}\n' \
  http://127.0.0.1:4000/metrics/
```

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

查询三个抓取任务：

```bash
curl -fsS 'http://127.0.0.1:9090/api/v1/targets?state=active' \
  | jq -r '.data.activeTargets[]
      | [.labels.job, .health, .scrapeUrl]
      | @tsv'
```

| Job | 健康 | Scrape URL |
|---|---|---|
| `agent` | `UP` | `http://agent:8080/metrics` |
| `gateway` | `UP` | `http://gateway:4000/metrics/` |
| `prometheus` | `UP` | `http://localhost:9090/metrics` |

## 6. 真实 Agent 运行

所有 ID 和指标均为最终镜像重建后的真实结果，未记录模型回答全文或任何凭据。

### 6.1 异步提交与轮询

```bash
created=$(curl -fsS --max-time 15 \
  http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{"input":"请只回答：最终异步验收通过","tenant":"acceptance"}')

run_id=$(printf '%s' "$created" | jq -r .run_id)
printf '%s' "$created" | jq .

for attempt in $(seq 1 120); do
  current=$(curl -fsS --max-time 10 \
    "http://127.0.0.1:8080/v1/runs/$run_id")
  status=$(printf '%s' "$current" | jq -r .status)
  if [ "$status" = completed ] || [ "$status" = failed ]; then
    printf '%s' "$current" | jq .
    break
  fi
  sleep 1
done
```

### 6.2 同步等待

```bash
curl -fsS --max-time 120 \
  http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{
    "input":"请只回答：最终同步验收通过",
    "tenant":"acceptance",
    "wait_timeout_ms":60000
  }'
```

### 6.3 同步等待超时后继续查询

```bash
timeout_response=$(curl -sS --max-time 15 \
  http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{
    "input":"请用三句话说明队列的作用",
    "tenant":"acceptance",
    "wait_timeout_ms":1
  }')

timeout_run_id=$(printf '%s' "$timeout_response" | jq -r .run_id)
printf '%s' "$timeout_response" | jq .

for attempt in $(seq 1 120); do
  current=$(curl -fsS --max-time 10 \
    "http://127.0.0.1:8080/v1/runs/$timeout_run_id")
  status=$(printf '%s' "$current" | jq -r .status)
  if [ "$status" = completed ] || [ "$status" = failed ]; then
    printf '%s' "$current" | jq .
    break
  fi
  sleep 1
done
```

| 场景 | Run ID | 结果 |
|---|---|---|
| 异步提交 | `d8c25d5c-0f3b-41bf-9dbf-c623744e9c9c` | 首次 HTTP 202，`queued`，空 `output`；查询后 `completed`，回答长度 8，耗时 1,869 ms |
| SSE | `569475dc-e314-416f-9474-861dbe933374` | `completed`，回答长度 120，耗时 1,138 ms |
| 同步等待 | `c80c01b8-dcbf-4314-8f83-fc1bcb792db0` | 等待期间完成，HTTP 200，`completed`，回答长度 8 |
| 同步等待超时 | `ab9d87fb-fec4-4dee-90b5-f2491c0171b2` | 超时返回 HTTP 202，`queued`，空 `output`；后台继续到 `completed`，回答长度 136 |

同步等待超时后，运行未取消，后续查询为 `completed`。

## 7. SSE 验收

SSE 运行 `569475dc-e314-416f-9474-861dbe933374` 的实测结果：

重新创建运行并连接事件流：

```bash
created=$(curl -fsS --max-time 15 \
  http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{
    "input":"请用两句话说明为什么 Agent 需要运行状态查询",
    "tenant":"acceptance"
  }')

run_id=$(printf '%s' "$created" | jq -r .run_id)
stream=$(curl -fsSN --max-time 120 \
  "http://127.0.0.1:8080/v1/runs/$run_id/events")

printf 'snapshot=%s status=%s delta=%s completed=%s\n' \
  "$(printf '%s' "$stream" | rg -c '^event: run\.snapshot$' || true)" \
  "$(printf '%s' "$stream" | rg -c '^event: run\.status$' || true)" \
  "$(printf '%s' "$stream" | rg -c '^event: run\.delta$' || true)" \
  "$(printf '%s' "$stream" | rg -c '^event: run\.completed$' || true)"
```

使用最后事件 ID 重连，确认没有重复旧事件：

```bash
last_event_id=$(printf '%s' "$stream" \
  | awk '/^id: / { value=$2 } END { print value }')

curl -fsSN --max-time 15 \
  -H "Last-Event-ID: $last_event_id" \
  "http://127.0.0.1:8080/v1/runs/$run_id/events"
```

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

使用以下命令读取 Prometheus 即时向量：

```bash
for query in \
  'sum(litellm_proxy_total_requests_metric_total)' \
  'sum(litellm_total_tokens_metric_total)' \
  'sum(agent_runs_total)' \
  'sum(agent_run_duration_ms_count)' \
  'sum(agent_runs_total{status="failed"}) or vector(0)'
do
  curl -fsS http://127.0.0.1:9090/api/v1/query \
    --data-urlencode "query=$query" \
    | jq -r --arg query "$query" \
      '[$query, (.data.result[0].value[1] // "无样本")] | @tsv'
done
```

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

检查数据源和自动加载的 Dashboard：

```bash
curl -fsS \
  http://127.0.0.1:8765/api/datasources/uid/prometheus/health \
  | jq .

curl -fsS \
  http://127.0.0.1:8765/api/dashboards/uid/pi-agent-overview \
  | jq '{
      title: .dashboard.title,
      panel_titles: [.dashboard.panels[].title]
    }'
```

浏览器访问：

```text
http://127.0.0.1:8765/d/pi-agent-overview/pi-agent-overview
```

本机使用 Chrome 无头模式生成脱敏截图：

```bash
'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  --headless=new --disable-gpu --hide-scrollbars \
  --no-first-run --no-default-browser-check \
  --window-size=1600,900 --virtual-time-budget=12000 \
  --screenshot=docs/evidence/grafana-dashboard.png \
  'http://127.0.0.1:8765/d/pi-agent-overview/pi-agent-overview?orgId=1&from=now-15m&to=now&refresh=5s&kiosk'
```

- Dashboard：`PI Agent Overview`
- UID：`pi-agent-overview`
- 数据源健康：`OK`
- Gateway Requests：7
- Gateway Tokens：1.99k
- Agent Runs：4
- Agent Failures：0

截图：[docs/evidence/grafana-dashboard.png](./docs/evidence/grafana-dashboard.png)

## 10. 重建与复验

保留数据卷，停止后重新构建并启动：

```bash
docker compose down
docker compose up -d --build
docker compose ps
```

重新检查四个容器、四个宿主机端点、三个 Prometheus targets 和 Grafana 数据源：

```bash
curl -fsS http://127.0.0.1:4000/health/liveliness
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:9090/-/healthy
curl -fsS http://127.0.0.1:8765/api/health | jq .

curl -fsS 'http://127.0.0.1:9090/api/v1/targets?state=active' \
  | jq -r '.data.activeTargets[]
      | [.labels.job, .health]
      | @tsv'

curl -fsS \
  http://127.0.0.1:8765/api/datasources/uid/prometheus/health \
  | jq .
```

随后按第 6.1 节再次提交一次 Agent 请求并查询至终态。本次最终验收在重建后得到：

| 检查项 | 结果 |
|---|---|
| 四容器 | 全部恢复 `healthy` |
| 四个宿主机探针 | 全部 HTTP 200 |
| 三个 Prometheus targets | 全部 `UP` |
| Agent 请求 | 新建运行达到 `completed`，`output` 非空 |
| Grafana | Dashboard 自动加载，截图已更新 |

## 11. 自动化测试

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

## 12. 容器与安全检查

检查四个容器的运行用户：

```bash
docker compose exec -T agent id
docker compose exec -T gateway id
docker compose exec -T grafana id
docker compose exec -T prometheus id
```

| 容器 | 运行用户 |
|---|---|
| `agent` | `uid=1000(node)` |
| `gateway` | `uid=10001(litellm)` |
| `grafana` | `uid=472(grafana)` |
| `prometheus` | `uid=65534(nobody)` |

检查 `.env` 未被 Git 跟踪且权限受限：

```bash
git ls-files --error-unmatch .env
git check-ignore -v .env
stat -f '%Sp' .env
```

预期第二条命令显示 `.env` 命中忽略规则，第三条输出 `-rw-------`。

检查 Agent 镜像环境变量不包含凭据：

```bash
docker image inspect week06-pi-agent:local \
  --format '{{json .Config.Env}}' | jq .
```

只输出相关运行容器中的变量名，不打印变量值：

```bash
for service in gateway agent prometheus grafana; do
  printf '%s: ' "$service"
  docker inspect "$(docker compose ps -q "$service")" \
    --format '{{range .Config.Env}}{{println .}}{{end}}' \
    | cut -d= -f1 \
    | rg '^(OPENAI_API_KEY|GATEWAY_API_KEY|LITELLM_MASTER_KEY|GRAFANA_ADMIN_PASSWORD)$' \
    | paste -sd ',' -
done
```

按 `.env` 中的真实值做精确字符串扫描，只输出变量名和是否命中，不打印值：

```bash
set -a
. ./.env
set +a

for variable_name in \
  OPENAI_API_KEY \
  LITELLM_MASTER_KEY \
  GRAFANA_ADMIN_PASSWORD
do
  value=${!variable_name}
  matches=$(rg -l -F --hidden \
    --glob '!.env' \
    --glob '!agent/node_modules/**' \
    --glob '!.git/**' \
    -- "$value" . || true)
  if [ -n "$matches" ]; then
    printf '%s=LEAK:%s\n' "$variable_name" "$matches"
  else
    printf '%s=not_found\n' "$variable_name"
  fi
done
```

检查结果：

- `.env` 未被 Git 跟踪，已被忽略，文件权限为 `-rw-------`。
- `OPENAI_API_KEY`、`LITELLM_MASTER_KEY`、`GRAFANA_ADMIN_PASSWORD` 的值未出现在 Git 跟踪文件、配置、文档或测试中。
- Agent 镜像配置中不包含凭据；运行中的 Agent 只有 `GATEWAY_API_KEY`，没有 `OPENAI_API_KEY`。
- 运行中的 Gateway 包含 `OPENAI_API_KEY` 和 `LITELLM_MASTER_KEY`；Prometheus 只含用于抓取的 `LITELLM_MASTER_KEY`。
- Grafana 只包含自身管理员密码映射，不包含模型或 Gateway 凭据。
- Agent 使用多阶段构建、独立生产依赖层和 `node` 非 root 用户。
- Gateway 依赖通过阿里云 PyPI 镜像安装，模型配置和上游密钥只注入 Gateway。

## 13. 飞书提交清单核对

| 提交项 | 当前文件或证据 | 状态 |
|---|---|---|
| 项目代码与配置 | `docker-compose.yml`、`agent/`、LiteLLM/Prometheus 配置、Grafana provisioning 与 Dashboard JSON | 已提交 |
| 环境模板与忽略规则 | `.env.example`、`.gitignore`、`agent/.dockerignore`、`gateway/.dockerignore`、`grafana/.dockerignore` | 已提交 |
| 依赖锁 | `agent/package-lock.json`，PI 固定为 `1.5.2` | 已提交 |
| `README.md` | 调用关系、版本、配置、端口、接口、指标、验收命令、实际结果和工程优化 | 已提交并补充 |
| `check.md` | 四容器健康、四端点、三 targets、真实 Agent 运行、指标前后值、Grafana 截图和重建复验 | 已完成 |
| 脱敏要求 | 本文件只记录变量名、统计值和 Run ID，不包含密钥或模型回答全文 | 已检查 |
| 必验项 | 四容器、厂商密钥隔离、两个业务服务的真实指标、服务名抓取和真实 Dashboard | 全部通过 |

结论：当前项目满足飞书作业的必验范围和提交清单，没有发现需要补做的功能项。
