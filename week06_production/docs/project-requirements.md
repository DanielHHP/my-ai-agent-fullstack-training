# PI Agent 容器化部署与可观测性需求说明

## 1. 文档信息

| 项目 | 内容 |
|---|---|
| 项目名称 | AI Agent 全栈工程师训练营作业六：用 Docker Compose 部署并验收 PI Agent |
| 文档类型 | 需求范围与验收说明 |
| 文档版本 | `1.1` |
| 方案状态 | 技术方案已确认，待施工 |
| 需求来源 | [飞书文档：AI Agent 全栈工程师训练营-作业六](https://geekbang.feishu.cn/docx/Z7XIdMWqToE4xUxhwRLcpSLcn5d) |
| 源文档版本 | `revision_id = 18` |
| 整理日期 | 2026-11-26 |
| 适用范围 | 当前 `week06_production` 目录，不涉及本仓库其他工程 |

## 2. 项目概述

使用 Docker Compose 构建并启动一套本地可运行的 PI Agent 系统。系统由 LiteLLM 模型网关、PI Agent HTTP 服务、Prometheus 和 Grafana 四个容器组成。四者均需从宿主机通过 HTTP 访问，容器之间通过 Compose 服务名通信。

项目必须打通以下完整链路：

```text
宿主机调用 Agent
      ↓
PI Agent
      ↓
LiteLLM Gateway
      ↓
OpenAI 兼容的上游模型
```

同时，Prometheus 需采集网关、Agent 和自身的指标；Grafana 需通过预配置的数据源和 Dashboard 展示真实运行数据。

## 3. 项目目标

1. 通过一条 `docker compose up -d --build` 命令启动四个服务。
2. 四个服务均达到健康状态，并能从宿主机通过 HTTP 访问。
3. 向 Agent 提交一次真实请求，获得非空回答。
4. 证明 Agent 经 LiteLLM 调用上游模型。
5. 证明 Prometheus 和 Grafana 能观测到本轮 Agent 请求产生的数据。
6. 系统可通过 `docker compose down` 停止，并能在保留数据卷的前提下重新构建、启动和复验。

## 4. 用户与系统边界

### 4.1 主要使用方

| 使用方 | 使用目标 |
|---|---|
| 本地开发者 | 启动、调试和验证整套 Agent 服务 |
| 课程验收者 | 按统一接口、指标和验收步骤检查作业完成度 |

### 4.2 系统输入

- 用户提交给 Agent 的 `input`。
- 用于区分运行来源的 `tenant`。
- 可选的同步等待超时参数。传入时等待运行结果，达到超时仍未完成则返回当前状态和空结果。
- 上游模型的厂商 API Key。
- LiteLLM 网关密钥和 Grafana 管理员密码。

### 4.3 系统输出

- Agent 最终回答、运行状态和运行标识。
- 可选的 SSE 运行事件流，包括状态变化和回答增量。
- 网关及 Agent 的 Prometheus 指标。
- Grafana 健康状态和监控面板。
- README、check 报告、截图等验收材料。

## 5. 需求范围

### 5.1 范围内

- 四容器 Docker Compose 编排：`gateway`、`agent`、`prometheus`、`grafana`。
- LiteLLM 网关配置、模型路由、鉴权和指标导出。
- PI Agent HTTP 封装、同步/异步运行接口、运行状态查询、SSE 运行事件流和运行指标。
- Prometheus 三目标抓取、鉴权、持久化和健康检查。
- Grafana 数据源、Dashboard 自动加载、持久化和健康检查。
- 环境变量模板、密钥隔离、忽略规则、Docker 构建优化。
- README、验收记录、Grafana 截图及重建复验材料。

### 5.2 范围外

- 引入 Postgres。本次采用课程要求的四容器、无 Postgres 配置。
- 生产级高可用、集群部署、水平扩容和跨主机网络。
- 面向公网的安全加固、完整的终端用户身份认证和租户权限体系。
- 与当前 `week06_production` 目录无关的其他工程改造。

## 6. 系统组成与调用关系

| Compose 服务名 | 职责 | 容器内端口 | 宿主机默认地址 | 宿主机端口变量 |
|---|---|---:|---|---|
| `gateway` | LiteLLM 模型网关 | 4000 | `http://127.0.0.1:4000` | `GATEWAY_PORT` |
| `agent` | PI Agent HTTP 服务 | 8080 | `http://127.0.0.1:8080` | `AGENT_PORT` |
| `prometheus` | 指标抓取、存储和查询 | 9090 | `http://127.0.0.1:9090` | `PROMETHEUS_PORT` |
| `grafana` | 指标可视化 | 8765 | `http://127.0.0.1:8765` | `GRAFANA_PORT` |

固定调用地址如下：

| 调用方 | 被调用方 | 地址 |
|---|---|---|
| Agent | LiteLLM Gateway | `http://gateway:4000` |
| Prometheus | Gateway 指标 | `gateway:4000/metrics` |
| Prometheus | Agent 指标 | `agent:8080/metrics` |
| Prometheus | Prometheus 自身指标 | `localhost:9090` |
| Grafana | Prometheus | `http://prometheus:9090` |

容器内端口固定。宿主机端口必须可通过 `.env` 修改。若 `8765` 被课程 Eval 后端占用，可将 `GRAFANA_PORT` 改为 `8766`，验收时使用修改后的端口。

## 7. 功能需求

以下功能需求均为必做项，另有标注的除外。验收标准编号用于追踪需求与结果。

### 7.1 LiteLLM 模型网关

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-GW-01 | 使用 LiteLLM 官方镜像或自建镜像。 | 网关可作为 `gateway` 服务启动。 |
| FR-GW-02 | 提交 LiteLLM 配置文件，并以只读方式挂载到容器。 | Compose 中存在只读配置挂载，配置文件随项目交付。 |
| FR-GW-03 | 配置逻辑模型名 `deepseek-flash`，指向 DeepSeek `https://api.deepseek.com` 的 OpenAI 兼容接口。 | `POST /v1/chat/completions` 使用该逻辑模型名时返回非空内容。 |
| FR-GW-04 | 厂商 API Key 通过环境变量注入，且只注入 `gateway` 容器。 | Agent、Prometheus、Grafana 容器不持有厂商 API Key。 |
| FR-GW-05 | 提供 `GET /health/liveliness`。 | 宿主机访问时返回 HTTP 200。 |
| FR-GW-06 | 提供带鉴权的 `POST /v1/chat/completions`。 | 携带正确网关凭据时，`choices[0].message.content` 非空。 |
| FR-GW-07 | 开启并暴露 Prometheus 指标。 | 携带网关凭据访问 `GET /metrics`，可读取真实的 `litellm_*` 指标。 |
| FR-GW-08 | `LITELLM_MASTER_KEY` 映射为 Agent 的 `GATEWAY_API_KEY`，同一个网关凭据也供 Prometheus 抓取。 | Agent 能通过网关鉴权；Prometheus 的网关 target 为 `UP`。 |
| FR-GW-09 | 若沿用 `LITELLM_VIRTUAL_KEY`，其值与 master key 相同。 | Compose 中不存在两个不一致的网关凭据。 |

网关凭据仅限本地课程作业使用。不得将实际密钥写入配置文件、镜像、README 或验收证据。

### 7.2 PI Agent HTTP 服务

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-AG-01 | 使用本机已安装的 PI 版本，即 `@earendil-works/pi-coding-agent@1.5.2`；Node.js 使用满足 `>= 22.19.0` 的版本。 | 依赖锁定为 PI `1.5.2`，README 记录实际 Node.js 版本。 |
| FR-AG-02 | 锁定依赖版本并提交 `package-lock.json`。 | 依赖安装使用锁文件，构建可复现。 |
| FR-AG-03 | Dockerfile 先复制依赖清单并执行 `npm ci`，再复制源码。 | 源码变更后可复用依赖层缓存。 |
| FR-AG-04 | Agent 依赖在镜像构建时安装，宿主机 `node_modules` 不进入构建上下文。 | `.dockerignore` 排除 `node_modules`。 |
| FR-AG-05 | HTTP 服务监听 `0.0.0.0:8080`。 | 容器内服务可被宿主机及 Prometheus 访问。 |
| FR-AG-06 | Agent 使用 `GATEWAY_BASE_URL=http://gateway:4000` 和 `GATEWAY_API_KEY` 调用网关。 | 一次 Agent 请求能经网关到达上游模型，并获得非空最终回答。 |
| FR-AG-07 | 需要保留运行数据时，通过卷挂载工作目录或数据目录。 | 容器重建后已配置保留的数据仍可访问。 |
| FR-AG-08 | 提供 `GET /health`。 | 返回 HTTP 200，JSON 至少包含 `{"status":"ok"}`。 |
| FR-AG-09 | 提供 `POST /v1/runs`，接收 `input`、`tenant` 和可选的同步等待超时。 | 响应包含 `run_id`、`status`、`output`。 |
| FR-AG-10 | 提供 `GET /v1/runs/{run_id}` 查询运行状态、终态和结果。 | 能按 `run_id` 跟踪 `queued`、`running`、`completed`、`failed`，终态为 `completed` 时结果非空。 |
| FR-AG-11 | HTTP 接口同时支持同步和异步模式。未传等待超时时，`POST /v1/runs` 立即返回 HTTP 202；传入等待超时时，最多等待指定时间。 | 异步响应立即包含 `run_id`；同步请求在超时前完成则返回终态，超时未完成则返回当前状态和空 `output`。 |
| FR-AG-12 | 接口内部统一采用异步任务执行。上游模型通过同步 HTTP 请求调用，HTTP 层不因同步等待超时取消后台运行。 | 等待超时只结束本次 HTTP 等待，任务仍可通过查询接口和 SSE 继续跟踪。 |
| FR-AG-13 | 提供 `GET /metrics`。 | 返回 Prometheus 文本格式的真实运行指标。 |
| FR-AG-14 | 至少提供 Agent 运行次数和运行耗时两类指标。 | 指标可被 Prometheus 成功抓取，并能反映测试请求。 |
| FR-AG-15 | 运行次数指标参考名为 `agent_runs_total`，类型为 Counter，按 `status` 和 `tenant` 区分。 | 新运行会按标签增加计数。 |
| FR-AG-16 | 运行耗时指标参考名为 `agent_run_duration_ms`，类型为 Histogram 或 Summary，单位为毫秒。 | 新运行会产生耗时观测，并能用于 Grafana 查询。 |
| FR-AG-17 | 若采用其他指标名，README 必须列出映射和实际查询语句。 | 验收者可依据 README 找到等价指标。 |
| FR-AG-18 | `GET /v1/runs/{run_id}/events` 提供 SSE 事件流。 | 本期必做；能推送运行状态、文本增量和终态事件，并支持运行中或结束后接入。 |

同步和异步模式共享同一个后台任务。未完成运行的 `output` 可以为空，但最终验收必须以 `completed` 且 `output` 非空为准。

### 7.3 Prometheus

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-PR-01 | 配置三个抓取任务：`gateway`、`agent`、`prometheus`。 | `GET /api/v1/targets` 中三个任务均为 `UP`。 |
| FR-PR-02 | Gateway 抓取目标为 `gateway:4000/metrics`。 | 能取得真实网关业务指标。 |
| FR-PR-03 | Agent 抓取目标为 `agent:8080/metrics`。 | 能取得真实 Agent 指标。 |
| FR-PR-04 | Prometheus 自采集目标为 `localhost:9090`。 | `up` 等自采指标可查询。 |
| FR-PR-05 | 抓取间隔建议 15 秒。 | 配置中可见抓取间隔。 |
| FR-PR-06 | 网关抓取使用 Bearer token。 | 正确鉴权后 target 为 `UP`，而非 `DOWN` 或 401。 |
| FR-PR-07 | 凭据从文件读取，例如 `bearer_token_file`，通过只读挂载或启动时写入受限权限文件。 | 凭据文件不进入版本管理，Prometheus 运行用户可读。 |
| FR-PR-08 | 持久化 `/prometheus` 数据目录。 | `docker compose down` 后重新启动，历史数据卷仍在。 |
| FR-PR-09 | 使用 `/-/healthy` 做健康检查，并将日志输出到 stdout/stderr。 | 健康检查通过，`docker compose ps` 显示 `healthy`。 |

验收前应先在 Prometheus 查询网关请求数和 Agent 运行数作为基线。首个样本尚不存在时，基线记录为“无样本”。

### 7.4 Grafana

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-GF-01 | 使用 `GF_SERVER_HTTP_ADDR=0.0.0.0` 和 `GF_SERVER_HTTP_PORT=8765` 设置监听。 | 宿主机可访问 Grafana。 |
| FR-GF-02 | 将 `GRAFANA_ADMIN_PASSWORD` 映射为 `GF_SECURITY_ADMIN_PASSWORD`。 | 容器通过环境变量取得管理员密码，密码不写入镜像。 |
| FR-GF-03 | 使用 provisioning 自动加载 Prometheus 数据源。 | Grafana 启动后可查询 `http://prometheus:9090`。 |
| FR-GF-04 | 使用 provisioning 自动加载至少一份 Dashboard JSON。 | 无需手工导入即可看到 Dashboard。 |
| FR-GF-05 | Dashboard 至少包含四个面板：网关请求数、网关 Token 用量或成本、Agent 运行数、Agent 耗时或错误。 | 四类信息均有对应面板。 |
| FR-GF-06 | 发出测试请求后，至少两个面板显示真实的非零数据。 | Dashboard 截图可作为验收证据。 |
| FR-GF-07 | 持久化 `/var/lib/grafana`。 | 容器重启或重建后，配置和运行数据仍保留。 |
| FR-GF-08 | 使用 `/api/health` 做健康检查。 | 返回 HTTP 200，且响应中的 `database` 为 `ok`。 |

### 7.5 Docker Compose 编排

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-DC-01 | 在 `docker-compose.yml` 中定义四个服务：`gateway`、`agent`、`prometheus`、`grafana`。 | `docker compose config --services` 返回四个服务。 |
| FR-DC-02 | 四个服务加入 Compose 项目网络，并通过服务名互访。 | 容器间固定地址可访问，无跨网络或依赖宿主机回环地址的调用。 |
| FR-DC-03 | 四个服务均发布宿主机端口。 | 四个宿主机 HTTP 入口均可访问。 |
| FR-DC-04 | 端口建议绑定 `127.0.0.1`，并支持 `.env` 覆盖，例如 `127.0.0.1:${GATEWAY_PORT:-4000}:4000`。 | 未设置变量时使用默认端口；设置变量后映射同步变化。 |
| FR-DC-05 | 四个服务均配置 `healthcheck`。 | `docker compose ps` 中四个服务最终均为 `healthy`。 |
| FR-DC-06 | 使用 `depends_on` 和 `condition: service_healthy` 实现 `gateway → agent → prometheus → grafana` 的启动顺序。 | 被依赖服务健康后才启动下游服务。 |
| FR-DC-07 | 为 Grafana 预留初始化时间。 | Grafana 的首次启动和健康检查不会因初始化耗时被误判失败。 |
| FR-DC-08 | 提供 `.env.example`。 | 示例只含变量名、默认值和占位符，不含真实密钥。 |
| FR-DC-09 | 提供 `.gitignore`。 | `.env` 和本地凭据文件被排除在版本管理之外。 |
| FR-DC-10 | 为每个自建构建上下文提供对应的 `.dockerignore`。 | `.env`、本地凭据文件和宿主机 `node_modules` 不进入镜像构建上下文。 |
| FR-DC-11 | 一条命令启动全部服务。 | 在 Compose 文件目录执行 `docker compose up -d --build` 成功。 |
| FR-DC-12 | 一条命令停止全部服务。 | 在 Compose 文件目录执行 `docker compose down` 成功。 |

### 7.6 可复现、交付与证据

| 编号 | 需求 | 验收标准 |
|---|---|---|
| FR-DL-01 | README 写明调用关系、依赖版本、配置步骤、端口、验收命令和实际结果。 | 新使用者可按 README 独立启动并验证。 |
| FR-DL-02 | README 写明接口与指标映射、端口表、工程优化内容及改动位置。 | 非课程中出现的指标名也有明确说明。 |
| FR-DL-03 | 检查 Dockerfile、构建上下文、自建镜像和 Agent 容器凭据配置。 | 交付脱敏后的检查结论，不原样公开插值后的 Compose 配置或环境变量。 |
| FR-DL-04 | 至少完成一项工程优化。 | 可选项包括非 root 用户运行、多阶段构建或镜像瘦身，并记录具体改动。 |
| FR-DL-05 | 使用真实运行输出形成验收证据。 | `check.md` 和截图与本次运行一致，提交前已脱敏。 |
| FR-DL-06 | 保留数据卷执行 `docker compose down` 后，重新构建并启动。 | 四个服务恢复健康，Dashboard 自动加载，Agent 请求链路再次验证成功。 |

## 8. 配置与安全约束

### 8.1 关键配置项

| 配置项 | 用途 | 约束 |
|---|---|---|
| `GATEWAY_PORT` | Gateway 宿主机端口 | 默认 4000 |
| `AGENT_PORT` | Agent 宿主机端口 | 默认 8080 |
| `PROMETHEUS_PORT` | Prometheus 宿主机端口 | 默认 9090 |
| `GRAFANA_PORT` | Grafana 宿主机端口 | 默认 8765，可改为 8766 等可用端口 |
| `LITELLM_MASTER_KEY` | LiteLLM 网关凭据 | 仅通过环境变量或安全文件注入 |
| `LITELLM_VIRTUAL_KEY` | 可选的网关虚拟键 | 若使用，必须与 master key 相同 |
| `GATEWAY_API_KEY` | Agent 调网关凭据 | 映射自 `LITELLM_MASTER_KEY` |
| `GATEWAY_BASE_URL` | Agent 访问网关的基础地址 | 容器内固定为 `http://gateway:4000` |
| `GRAFANA_ADMIN_PASSWORD` | Grafana 管理员密码 | 通过环境变量映射，不写入配置文件 |
| `OPENAI_API_KEY` | DeepSeek 上游模型鉴权 | 名称与 OpenAI 协议一致；只注入 `gateway` 容器 |

### 8.2 安全与密钥要求

- 真实密钥只允许在运行时注入。
- `.env`、本地网关凭据文件和其他敏感文件必须同时排除在版本管理和镜像构建上下文之外。
- Prometheus 的 Bearer token 文件必须使用只读挂载或受限权限写入，并保证容器运行用户可读。
- 验收材料中只记录变量名、路径和脱敏结论，不记录密钥明文。
- 宿主机端口建议绑定 `127.0.0.1`，避免默认暴露到局域网或公网。

## 9. 非功能需求

| 类别 | 要求 |
|---|---|
| 可启动性 | 一条命令启动四个服务，失败时能通过健康状态和日志定位 |
| 可访问性 | 四个服务均可从宿主机通过 HTTP 访问 |
| 可观测性 | 三条抓取任务持续 `UP`；网关、Agent 和 Grafana 均有真实数据 |
| 可复现性 | 锁定 Node 和 PI 相关依赖，提交 lock 文件，构建时使用 `npm ci` |
| 数据持久性 | Prometheus、Grafana 和 Agent 运行数据目录均使用卷持久化 |
| 安全性 | 厂商密钥与网关密钥隔离，敏感文件不进入 Git 或镜像，证据脱敏 |
| 可维护性 | 配置、启动、调用关系、接口、指标和验收方法在 README 中有据可查 |
| 兼容性 | Node.js `>= 22.19.0`，PI `1.5.2`，DeepSeek 上游使用 OpenAI Chat Completions 兼容接口 |

源文档未规定统一的接口 P95 延迟、同步等待上限或后台运行超时。实现时应提供可配置参数，并在 README 中说明实际取值；监控计数变化的最长等待时间按验收要求为 60 秒。

## 10. 端到端验收标准

所有验收证据必须来自本次真实运行，并在提交前脱敏。

### AC-01 配置准备

- 已从 `.env.example` 创建 `.env`。
- 已配置上游模型密钥、网关密钥和 Grafana 管理员密码。
- 实际端口与验收命令中的端口一致。

### AC-02 启动与四入口健康

执行：

```bash
docker compose up -d --build
docker compose ps
```

通过条件：

1. 四个服务均已启动。
2. `gateway`、`agent`、`prometheus`、`grafana` 最终均为 `healthy`。
3. 以下探针均返回 HTTP 200：

```bash
curl -fsS http://127.0.0.1:4000/health/liveliness
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:9090/-/healthy
curl -fsS http://127.0.0.1:8765/api/health
```

4. Grafana 健康响应中的 `database` 为 `ok`。
5. 浏览器能打开 Grafana 首页或登录页。

修改过宿主机端口时，应同步替换上述命令和证据中的端口。

### AC-03 Gateway 与指标端点

通过条件：

1. 使用已配置的逻辑模型名请求 Gateway，返回非空回答。
2. `choices[0].message.content` 非空。
3. 携带网关凭据访问 Gateway `/metrics`，可读取真实 `litellm_*` 指标。
4. Agent `/metrics` 返回 Prometheus 文本格式的真实指标。

### AC-04 Prometheus 抓取目标

通过条件：

1. 访问 `GET /api/v1/targets` 时，`gateway`、`agent`、`prometheus` 三个任务均为 `UP`。
2. Gateway target 的 401、404、307 等问题已排除。
3. 网关直连测试请求已等待进入 Prometheus，再记录正式验收的基线。

### AC-05 Agent 完整调用链

Gateway 直连测试完成后，在 Prometheus 记录基线和请求后值：

```promql
sum(litellm_proxy_total_requests_metric_total)
sum(agent_runs_total)
```

实际指标名可能与示例不同；若不同，必须使用项目 README 中给出的等价查询。首个样本不存在时，基线记录为“无样本”。

随后只向 Agent 发起请求：

```bash
curl -fsS http://127.0.0.1:8080/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{"input":"用一句话说明什么是幂等","tenant":"demo"}'
```

通过条件：

1. 保存响应中的 `run_id`。
2. 未传等待超时时立即返回 202 和 `run_id`。
3. 在查询接口持续轮询到终态；终态必须为 `completed`，`output` 非空。
4. 连接 `GET /v1/runs/{run_id}/events`，能收到运行状态、至少一个回答增量事件和 `completed` 终态；运行结束后重连仍能获得终态快照。
5. 另发一次带较短等待超时的请求，验证超时未完成时返回当前状态和空 `output`，且后台运行仍可通过查询或 SSE 继续到终态。
6. 在没有其他测试流量的情况下，最多等待 60 秒，Gateway 请求总数和 Agent 运行总数均超过各自基线。
7. 基线为“无样本”时，本轮请求后两条指标均应查到正值。

### AC-06 Grafana 数据展示

通过条件：

1. Grafana 数据源可查询。
2. 时间范围覆盖本轮请求。
3. Dashboard 至少包含网关请求数、网关 Token 用量或成本、Agent 运行数、Agent 耗时或错误四类面板。
4. 至少两个面板显示真实非零数据。
5. 保存可用于验收的 Dashboard 截图。

### AC-07 重建与复验

执行：

```bash
docker compose down
docker compose up -d --build
```

通过条件：

1. 保留数据卷后重新启动成功。
2. 四个服务恢复健康。
3. Dashboard 自动加载。
4. 再次完成一次 Agent 请求验收。
5. 重建前后的关键状态、指标和结果写入 `check.md`。

### AC-08 安全与交付检查

通过条件：

1. Git 跟踪内容和镜像构建上下文中没有真实 `.env` 或凭据文件。
2. 厂商 API Key 只注入 `gateway` 容器。
3. Prometheus 能通过安全文件取得 Gateway Bearer token。
4. README、`check.md` 和截图中没有密钥明文或未经脱敏的环境变量。
5. 至少一项工程优化已完成，并记录了改动位置。

## 11. 最终交付物

| 交付项 | 最低内容 |
|---|---|
| Docker Compose 与配置 | `docker-compose.yml`、Agent Dockerfile、依赖锁文件、LiteLLM 配置、Prometheus 配置、Grafana provisioning 与 Dashboard JSON |
| 项目代码 | PI Agent HTTP 服务、运行接口、运行查询、指标实现 |
| 环境模板 | `.env.example`、`.gitignore`、相关构建上下文的 `.dockerignore` |
| `README.md` | 依赖版本、配置与启动步骤、调用关系、端口表、接口和指标映射、验收方法、工程优化 |
| `check.md` | 四容器健康状态、四宿主机端点响应、三 target 状态、Agent 运行终态、两条指标前后值、Grafana 截图、重建复验结果 |

## 12. 验收证据记录建议

`check.md` 建议至少记录以下字段：

| 证据项 | 记录内容 |
|---|---|
| 环境 | PI、Node.js、Docker、Docker Compose 版本 |
| 容器健康 | 四个服务名、状态、健康检查结果 |
| 宿主机端点 | 四个 URL 及 HTTP 状态码 |
| Gateway 直连 | 模型名、响应状态、回答是否非空、指标是否可见 |
| Prometheus targets | 三个 target 名称、状态、相关错误信息（如有） |
| Agent 运行 | `run_id`、状态变化、最终状态、`output` 是否非空 |
| 指标前后值 | Gateway 请求数、Agent 运行数在请求前后的值 |
| Grafana | 数据源状态、非零面板数量、截图路径 |
| 重建复验 | 重建命令、四容器健康、完整链路是否复验通过 |
| 安全检查 | 密钥注入范围、敏感文件排除情况、脱敏结论 |

所有截图和日志在贴入提交材料前必须检查并脱敏。

## 13. 风险与已知排查方向

| 风险或现象 | 处理方向 |
|---|---|
| 宿主机无法访问服务 | 检查 `docker compose ps`、`docker compose port`，确认服务监听 `0.0.0.0` |
| Agent 调 Gateway 返回 401 | 核对 `GATEWAY_API_KEY` 与 Gateway 鉴权配置；只记录变量名和结论 |
| Prometheus 的 Gateway target 为 `DOWN` | 401 检查 token 文件路径和权限；404 检查指标导出配置；307 检查指标路径和重定向 |
| Grafana 面板无数据 | 先在 Prometheus 检查 `up` 和业务指标，再检查数据源、PromQL 和时间范围 |
| PI 编译或构建失败 | 核对 Node、PI 锁定版本、类型声明，以及 lock 文件是否进入构建上下文 |
| 模型回答为空 | 查看 `finish_reason`；若为 `length`，检查输出预算是否在推理阶段耗尽 |
| Grafana 端口冲突 | 修改 `GRAFANA_PORT`，同步更新访问地址和验收命令 |
| 验收没有业务指标增量 | 排除其他测试流量，等待最多 60 秒，并确认 Agent 确实经过 Gateway |

## 14. 已确认决策与默认方案

### 14.1 已确认决策

| 编号 | 决策 |
|---|---|
| D-01 | Agent HTTP 接口同时支持同步和异步模式。传入等待超时表示同步模式；超时未完成时返回当前状态和空结果。内部统一异步执行，等待超时不取消后台任务。 |
| D-02 | 上游使用 DeepSeek，Base URL 为 `https://api.deepseek.com`，模型 ID 为 `deepseek-flash`，协议兼容 OpenAI，密钥变量名使用 `OPENAI_API_KEY`。 |
| D-03 | PI 使用本机当前版本 `@earendil-works/pi-coding-agent@1.5.2`。 |
| D-04 | SSE 接口 `GET /v1/runs/{run_id}/events` 纳入本期必做范围。 |
| D-05 | 同步等待字段使用 `wait_timeout_ms`，单位为毫秒，范围 1 到 120000。未传时异步返回；超时未完成时返回 HTTP 202、当前状态、`run_id` 和空 `output`；等待期间完成时返回 HTTP 200 和终态。 |
| D-06 | PI 本期关闭 Bash、文件读写、编辑等全部 Agent 工具，只保留模型回答能力；后续按新需求扩展。 |
| D-07 | Docker 镜像配置属于本期施工范围，包括 Agent Dockerfile、镜像构建优化、镜像版本锁定、配置挂载及构建上下文忽略规则；不包含镜像仓库推送和生产发布流水线。 |
| D-08 | Agent 默认最多并发执行 4 个任务，另有最多 100 个等待任务进入 FIFO 队列。队列容量只统计等待任务；4 个执行任务和 100 个等待任务占满后，新请求直接返回 HTTP 429 和 `RUN_QUEUE_FULL`，不创建运行，也不调用 Gateway 或 DeepSeek。同步等待时间包含排队时间。 |

### 14.2 已采用的默认值

| 编号 | 事项 | 默认值 |
|---|---|---|---|
| Q-01 | 不同 `tenant` 的上下文隔离 | 每次运行创建独立的内存会话，`tenant` 仅用于记录和指标标签 |
| Q-02 | SSE 的事件名称、重连和重放协议 | 使用命名事件、递增事件 ID、`Last-Event-ID` 重放和 15 秒心跳 |
| Q-03 | 后台运行最长执行时间 | 默认 300000 毫秒，可配置 |
| Q-04 | Agent 容器重启时正在运行的任务 | `queued` 任务恢复入队；`running` 任务标记 `failed`，不自动重试，避免重复计费 |
| Q-05 | Prompt、温度、最大输出 Token 等模型参数 | 固定系统提示词，温度 0.2，最大输出 2048 Token，全部可配置 |

当前没有阻塞工程实现的待确认项。

## 15. 完成判定

只有同时满足以下条件，项目才视为验收完成：

- 四容器通过 Compose 一条命令启动，全部健康，四个宿主机 HTTP 入口可用。
- Gateway 能经真实上游模型返回非空回答，厂商密钥仅存在于 Gateway 容器。
- Agent 能完成真实运行并返回非空最终回答；异步实现可查询至终态。
- Prometheus 三个 target 均为 `UP`，Gateway 与 Agent 指标均由真实请求驱动。
- Grafana Dashboard 至少两个面板显示本轮真实非零数据。
- 四条链路证据闭合：Agent 返回成功、Gateway 指标增长、Agent 指标增长、Grafana 可见数据。
- 执行 `docker compose down` 后可重新构建、启动并复验。
- 所有规定材料齐全，真实输出已脱敏。
