# PI Agent 施工任务拆解计划

## 1. 文档信息

| 项目 | 内容 |
|---|---|
| 文档类型 | 施工任务拆解与执行计划 |
| 文档版本 | `1.1` |
| 计划状态 | 施工完成，最终验收通过 |
| 需求依据 | [项目需求说明](./project-requirements.md) |
| 技术依据 | [技术方案设计](./technical-design.md) |
| 整理日期 | 2026-11-27 |
| 最后更新 | 2026-11-28 |
| 适用范围 | 当前 `week06_production` 目录 |

## 2. 计划目标

将已确认的技术方案拆分成可按顺序执行、可中途验证、可回滚定位的工作包。每个任务必须满足以下条件后才进入下一任务：

1. 源码、配置或文档已实际产出。
2. 本任务级测试或检查已执行。
3. 输出满足技术方案中的接口、状态、安全或可观测性约束。
4. 未将真实密钥写入仓库、镜像或验收材料。

## 3. 当前基线

### 3.1 已完成

| 编号 | 事项 | 状态 |
|---|---|---|
| P-00 | 飞书原始需求整理 | 已完成 |
| P-01 | 需求范围与验收标准说明 | 已完成 |
| P-02 | 技术方案设计 | 已完成 |
| P-03 | 同步/异步、DeepSeek、PI 版本、SSE、工具权限、Docker 镜像范围确认 | 已完成 |

### 3.2 施工与验收结果

- Agent 应用、26 项自动化测试、Dockerfile 和 Compose 编排已完成。
- LiteLLM、Prometheus、Grafana 配置已通过四容器集成验证。
- DeepSeek 真实同步、异步、SSE、超时继续执行链路已通过。
- `README.md`、`check.md`、Grafana Dashboard 截图和脱敏检查已完成。
- 已执行保留数据卷的停止、重建和最终复验。

## 4. 施工范围

### 4.1 范围内

- TypeScript/Fastify Agent HTTP 服务。
- PI `@earendil-works/pi-coding-agent@1.5.2` SDK 集成。
- 同步/异步运行接口。
- 运行状态、结果和事件的文件持久化。
- SSE 运行事件流。
- Agent 运行指标。
- LiteLLM 到 DeepSeek 的模型网关配置。
- Prometheus 三目标采集。
- Grafana 数据源和四面板 Dashboard。
- 四服务 Docker Compose 编排。
- Agent 多阶段、非 root 镜像。
- 第三方镜像版本锁定和配置挂载。
- 验收文档、证据和重建复验。

### 4.2 范围外

- 镜像仓库推送和生产发布流水线。
- 多架构镜像、镜像签名和 SBOM 发布。
- Kubernetes 部署。
- 多副本、高可用和消息队列。
- 用户登录、租户鉴权和多轮会话存储。
- PI Agent 工具能力，本期关闭 Bash、文件读写和编辑工具。

## 5. WBS 总览

| 任务 | 名称 | 主要交付物 | 依赖 | 状态 |
|---|---|---|---|---|
| T01 | Agent 工程基础 | TypeScript 工程、依赖锁、配置骨架 | P-03 | 已完成 |
| T02 | LiteLLM 与 DeepSeek 接入 | LiteLLM 配置、直连验证 | T01 | 已完成 |
| T03 | PI 运行时集成 | PI 会话、事件映射、超时与清理 | T01、T02 | 已完成 |
| T04 | 运行状态、存储与队列 | 运行模型、文件存储、FIFO 队列、恢复 | T01 | 已完成 |
| T05 | Agent HTTP 接口 | 健康、同步/异步提交、运行查询 | T03、T04 | 已完成 |
| T06 | SSE 事件流 | 事件持久化、实时推送、重连重放 | T03、T04 | 已完成 |
| T07 | Agent 指标 | `/metrics`、运行计数、耗时、队列指标 | T04 | 已完成 |
| T08 | Agent 镜像 | 多阶段 Dockerfile、非 root、忽略规则 | T01、T05、T06、T07 | 已完成 |
| T09 | Prometheus | 三目标抓取、Bearer token、持久化 | T02、T07 | 已完成，三目标 `UP` |
| T10 | Grafana | 数据源、Dashboard、持久化 | T09 | 已完成，四面板自动加载 |
| T11 | Compose 集成 | 四服务编排、网络、卷、环境变量 | T02、T08、T09、T10 | 已完成，四容器健康 |
| T12 | 端到端验收 | 真实调用、监控数据、重建复验 | T11 | 已完成 |
| T13 | 交付材料收尾 | README、check.md、脱敏检查 | T12 | 已完成 |

## 6. 详细任务与工作包

### T01 Agent 工程基础

目标：建立能够独立编译、测试和启动的 Agent 工程。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP01.1 | 创建 `agent/` TypeScript 工程和基础目录 | `package.json`、`tsconfig.json`、`src/` 目录结构 | 工程可被标准 Node.js 工具识别 |
| WP01.2 | 锁定 Node、PI 和运行依赖版本 | `@earendil-works/pi-coding-agent@1.5.2`、Fastify、`prom-client`、`package-lock.json` | `npm ci` 可安装，PI 版本精确为 `1.5.2` |
| WP01.3 | 建立配置加载与校验 | 环境变量读取、默认值、启动时校验 | 缺失必填配置时给出明确错误，不打印密钥 |
| WP01.4 | 建立测试、类型检查和构建脚本 | `test`、`typecheck`、`build` 脚本及初始测试 | 脚本可执行，初始测试通过 |

任务门禁：

- `npm ci` 成功。
- TypeScript 类型检查通过。
- 基础测试通过。
- 工程内不含真实 `.env` 或密钥。

### T02 LiteLLM 与 DeepSeek 接入

目标：验证 Gateway 可以代表 Agent 安全调用 DeepSeek。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP02.1 | 编写 LiteLLM 模型配置 | `config/litellm/config.yaml` | 逻辑模型 `deepseek-flash` 指向 `https://api.deepseek.com` |
| WP02.2 | 配置上游密钥和网关密钥 | Compose 环境变量接口、配置说明 | 只允许 Gateway 获得 `OPENAI_API_KEY` |
| WP02.3 | 配置健康检查与指标鉴权 | Gateway 健康端点、`/metrics` 凭据方案 | 存活接口可访问，指标接口需要 Bearer token |
| WP02.4 | 执行 Gateway 直连冒烟测试 | 临时测试记录，不保存密钥 | `/v1/chat/completions` 返回非空内容，指标可读取 |

任务门禁：

- Gateway 可启动。
- DeepSeek 模型调用成功。
- 401 鉴权和 `/metrics` 凭据行为符合预期。
- 密钥未进入源码、镜像或日志。

### T03 PI 运行时集成

目标：通过 PI SDK 执行单次 Agent 回答，并将 PI 事件转换为 Agent 领域事件。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP03.1 | 增加 PI `models.json` | `config/pi/models.json` | provider 指向 `http://gateway:4000/v1`，模型为 `deepseek-flash` |
| WP03.2 | 实现模型运行时和会话工厂 | `src/pi/runtime.ts` | 每次运行创建独立内存会话，关闭全部工具 |
| WP03.3 | 实现 PI 事件映射 | `src/pi/event-mapper.ts` | 能提取文本增量、最终消息、Token 用量和终态 |
| WP03.4 | 实现调用超时与资源释放 | 运行超时控制、`session.abort()`、`session.dispose()` | 超时会终止后台运行，结束后不残留会话 |
| WP03.5 | 编写 PI 集成测试 | Fake Gateway 或注入式 fake runtime 测试 | 成功、空回答、超时和异常路径均有覆盖 |

任务门禁：

- PI 经 Gateway 获得非空回答。
- 回答增量事件可被测试观察。
- 工具集为空。
- 会话能可靠释放。

### T04 运行状态、存储与队列

目标：建立统一运行模型，并保证同步、异步、查询和 SSE 使用同一份状态。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP04.1 | 定义运行对象和状态机 | `src/runs/types.ts`、状态转换校验 | 仅允许 `queued → running → completed/failed` |
| WP04.2 | 实现文件存储 | `src/runs/store.ts`、`/data/runs/<id>/run.json` | 快照原子写入，读取结果可恢复 |
| WP04.3 | 实现 FIFO 队列和并发限制 | `src/runs/queue.ts` | 支持 4 个并发槽位、100 个等待位置、原子接纳检查和 HTTP 429 错误信号 |
| WP04.4 | 实现重启恢复 | 启动扫描与状态修复 | `queued` 恢复，`running` 标记失败，终态保持不变 |
| WP04.5 | 编写状态、存储和恢复测试 | 单元测试 | 覆盖转换、原子写、4 个执行任务加 100 个排队任务、第 105 个请求返回 429 和重启场景 |

任务门禁：

- 同一 `run_id` 在 POST、GET 和 SSE 中指向同一记录。
- 状态转换无非法跳转。
- 空闲槽位直接执行，槽位满时进入 FIFO 队列，队列只统计等待任务。
- 第 105 个未终态请求返回 429，不创建运行且不调用上游。
- 重启后记录完整可读。

### T05 Agent HTTP 接口

目标：实现课程要求的健康、运行提交和运行查询接口。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP05.1 | 实现 `GET /health` | 路由和健康检查 | 返回 200，至少包含 `{"status":"ok"}` |
| WP05.2 | 实现 `POST /v1/runs` 异步模式 | 请求校验、任务创建、202 响应 | 未传 `wait_timeout_ms` 时立即返回 `run_id`、状态和空 `output` |
| WP05.3 | 实现同步等待模式 | 条件等待逻辑 | 等待时间包含排队和执行；完成时返回 200 终态；超时未完成时返回 202 当前状态和空 `output` |
| WP05.4 | 实现 `GET /v1/runs/{run_id}` | 查询和 404 处理 | 可查询全部状态，终态回答正确 |
| WP05.5 | 统一错误响应与请求限制 | 错误码、JSON 校验、队列满映射 | 队列满返回 429 和 `RUN_QUEUE_FULL`，且不产生运行或上游调用 |
| WP05.6 | 编写 API 测试 | HTTP 集成测试 | 同步成功、同步超时、异步、失败和未知 ID 均覆盖 |

任务门禁：

- 同步等待超时不取消后台任务。
- 同步等待时间包含排队时间。
- 所有接口共享同一运行状态。
- 接口响应结构与技术方案一致。

### T06 SSE 事件流

目标：提供可持久化、可重连、与后台任务解耦的 SSE 事件流。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP06.1 | 定义事件模型和顺序号 | `src/runs/events.ts` | 每运行事件序号单调递增 |
| WP06.2 | 实现事件追加存储 | `events.jsonl` 写入与读取 | 先持久化再广播 |
| WP06.3 | 实现订阅分发器 | 单运行多订阅者、缓冲和终止广播 | 客户端断开不影响后台任务 |
| WP06.4 | 实现 SSE 路由 | `src/routes/events.ts` | 正确设置 SSE 响应头，发送快照和后续事件 |
| WP06.5 | 实现 Last-Event-ID 重放 | 重放边界与去重 | 只发送指定 ID 之后的事件 |
| WP06.6 | 实现心跳、终态关闭和背压处理 | 15 秒心跳、连接清理 | 长连接可被可靠关闭，资源可释放 |
| WP06.7 | 编写 SSE 测试 | 事件、重放、终态和断线测试 | 终态后接入仍可取得快照；重连无重复旧事件 |

任务门禁：

- SSE 能接收 `run.snapshot`、`run.status`、`run.delta` 和 `run.completed`。
- 终态后接入可读取终态。
- 断线重连能按 ID 重放。
- 客户端断开不中断 Agent 运行。

### T07 Agent 指标

目标：暴露真实反映 Agent 运行状态的 Prometheus 指标。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP07.1 | 定义指标 | Counter、Histogram、Gauge | 包含 `agent_runs_total` 和 `agent_run_duration_ms` |
| WP07.2 | 在队列和运行状态机中埋点 | 任务入队、运行开始、终态、耗时 | 每次运行只计一次终态 |
| WP07.3 | 实现 `GET /metrics` | Prometheus 文本输出 | 返回真实进程指标和业务指标 |
| WP07.4 | 编写指标测试 | 指标标签、计数和耗时测试 | 标签无 `run_id` 等高基数数据 |

任务门禁：

- Prometheus 格式解析成功。
- 完成一次运行后计数和耗时增加。
- 指标中没有密钥或原始输入。

### T08 Agent 镜像

目标：构建可复现、体积合理、非 root 运行的 Agent 镜像。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP08.1 | 编写多阶段 Dockerfile | `agent/Dockerfile` | 构建阶段安装依赖和编译，运行阶段仅保留必要产物 |
| WP08.2 | 实现依赖层缓存 | 先复制 `package*.json` 并 `npm ci` | 源码变更不重复安装依赖 |
| WP08.3 | 配置非 root 用户和权限 | 运行用户、数据目录权限 | 容器不以 root 运行，可写 `/data` |
| WP08.4 | 编写构建上下文忽略规则 | `agent/.dockerignore` | 排除 `node_modules`、`.env`、测试缓存和凭据 |
| WP08.5 | 本地构建和镜像检查 | 构建结果、用户检查、大小记录 | 镜像成功启动，日志和镜像层中无密钥 |

任务门禁：

- `docker build` 成功。
- `id` 显示非 root 用户。
- 镜像构建过程不需要宿主 `node_modules`。
- 无敏感文件进入镜像。

### T09 Prometheus

目标：稳定抓取 Gateway、Agent 和 Prometheus 自身指标。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP09.1 | 编写三目标抓取配置 | `prometheus.yml` | 三 job 的 target 和 15 秒间隔正确 |
| WP09.2 | 实现 Gateway Bearer token 安全注入 | entrypoint 和 token 文件 | 文件权限受限，Prometheus 可读 |
| WP09.3 | 配置数据目录和健康检查 | 卷、`/-/healthy`、日志输出 | 容器健康，数据卷持久化 |
| WP09.4 | 锁定 Prometheus 镜像版本 | Compose 镜像引用 | 不使用浮动 `latest` |
| WP09.5 | 验证 targets | 三目标状态检查 | Gateway、Agent、Prometheus 全部 `UP` |

任务门禁：

- Gateway 指标抓取无 401、404 或 307。
- 三个 target 均为 `UP`。
- Prometheus 重启后历史数据仍存在。

### T10 Grafana

目标：自动加载 Prometheus 数据源和至少四面板 Dashboard。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP10.1 | 配置数据源 provisioning | `datasources/` YAML | 自动加载 `http://prometheus:9090` |
| WP10.2 | 创建 Dashboard provisioning | `dashboards/` YAML 和 JSON | 启动后无需手工导入 |
| WP10.3 | 实现四个面板 | Gateway 请求、Token/成本、Agent 运行、Agent 耗时/错误 | 查询基于真实指标 |
| WP10.4 | 配置持久化、端口和健康检查 | 环境变量、卷、`/api/health` | 宿主机可访问，`database=ok` |
| WP10.5 | 真实数据验证与截图 | 非零面板截图 | 至少两个面板有非零数据 |

任务门禁：

- 数据源可查询。
- Dashboard 自动加载。
- 四类面板齐全。
- 至少两个面板显示本轮真实非零数据。

### T11 Docker Compose 集成

目标：通过一条命令启动并编排四个服务。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP11.1 | 定义四个服务和端口映射 | `docker-compose.yml` | 四服务与宿主机端口正确 |
| WP11.2 | 配置 Compose 网络和服务名调用 | 网络、固定内部 URL | Agent、Prometheus、Grafana 使用服务名互访 |
| WP11.3 | 配置健康检查和启动依赖 | 四份 healthcheck、`service_healthy` | 启动顺序为 Gateway → Agent → Prometheus → Grafana |
| WP11.4 | 配置数据卷和只读配置挂载 | 三个数据卷、配置挂载 | 数据和自动配置可持久化 |
| WP11.5 | 配置环境变量和密钥映射 | `.env.example`、Compose 映射 | `OPENAI_API_KEY` 只进入 Gateway，`GATEWAY_API_KEY` 由 master key 派生 |
| WP11.6 | 编写仓库忽略规则 | `.gitignore`、各构建上下文 `.dockerignore` | `.env`、凭据和宿主依赖文件被排除 |
| WP11.7 | 执行 Compose 静态检查 | `docker compose config` 脱敏检查 | 配置可解析，无明文密钥进入交付物 |

任务门禁：

- `docker compose config --services` 返回四个服务。
- `docker compose up -d --build` 成功。
- 四个容器均为 `healthy`。
- 四个宿主机探针返回 HTTP 200。

### T12 端到端验收

目标：用真实 DeepSeek 请求打通 Agent、Gateway、Prometheus 和 Grafana。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP12.1 | 记录验收环境与基线 | 版本、端口、四探针结果 | 环境可复现 |
| WP12.2 | 验证 Gateway 直连 | 非空回答、Gateway 指标 | `choices[0].message.content` 非空 |
| WP12.3 | 验证 Prometheus targets | 三目标状态 | 全部 `UP` |
| WP12.4 | 验证异步运行与查询 | `run_id`、状态、非空 `output` | 运行达到 `completed` |
| WP12.5 | 验证同步等待 | 完成返回和超时返回 | 两种路径均符合接口契约 |
| WP12.6 | 验证 SSE | 快照、状态、增量、终态、重连 | SSE 全链路通过 |
| WP12.7 | 验证指标增长 | 请求前后值 | Gateway 与 Agent 指标均增长 |
| WP12.8 | 验证 Grafana | 数据源、面板、截图 | 至少两个面板非零 |
| WP12.9 | 验证重建 | `down`、`up -d --build`、复验 | 数据卷保留，四容器恢复健康，链路再次通过 |

任务门禁：

- 四条链路证据闭合：Agent 回答、Gateway 指标、Agent 指标、Grafana 数据。
- 同步、异步和 SSE 三种调用方式均有真实结果。
- 重建后再次完成一次 Agent 请求。
- 所有证据已脱敏。

### T13 交付材料收尾

目标：形成可审阅、可复现的最终作业交付。

| 工作包 | 工作内容 | 交付物 | 完成标准 |
|---|---|---|---|
| WP13.1 | 编写 README | 调用关系、版本、配置、端口、接口、指标、验收命令 | 新使用者可按文档独立运行 |
| WP13.2 | 记录工程优化 | 多阶段、非 root、缓存、忽略规则及改动位置 | 至少一项优化有明确证据 |
| WP13.3 | 编写 `check.md` | 健康、端点、targets、运行、指标、Grafana、重建结果 | 使用本次真实输出 |
| WP13.4 | 整理截图 | `docs/evidence/grafana-dashboard.png` | 至少两个面板有非零数据 |
| WP13.5 | 执行密钥与交付检查 | 文件名、变量名、镜像层、材料脱敏结论 | 无密钥、无 `.env`、无未脱敏日志 |
| WP13.6 | 最终检查 | 文件清单、测试结果、验收映射 | 所有必验项有对应证据 |
| WP13.7 | 对比 GHCR 代理速度 | README 中的实测结果与实际镜像来源 | 使用相同 layer 可重复测速，并说明 Grafana 不适用 GHCR 代理 |

任务门禁：

- 所有规定文件齐全。
- 测试和验收记录可复现。
- 验收材料无敏感信息。
- 完成判定满足需求文档要求。

## 7. 依赖关系与施工批次

```text
T01 → T02 → T03
T01 → T04
T03 + T04 → T05
T03 + T04 → T06
T04 → T07
T05 + T06 + T07 → T08
T02 + T07 → T09
T09 → T10
T02 + T08 + T09 + T10 → T11
T11 → T12 → T13
```

建议施工批次：

| 批次 | 包含任务 | 目的 |
|---|---|---|
| B0 | 计划批准 | 确认范围、顺序和门禁 |
| B1 | T01 | 建立可编译、可测试的工程骨架 |
| B2 | T02、T04 | 接通 Gateway 配置，同时建立运行领域模型 |
| B3 | T03 | 接入真实 PI 运行时 |
| B4 | T05、T06、T07 | 完成对外 API、SSE 和指标 |
| B5 | T08、T09、T10 | 完成 Agent 镜像和可观测性组件 |
| B6 | T11 | 完成四容器集成与启动 |
| B7 | T12 | 执行真实端到端验收与问题修复 |
| B8 | T13 | 完成交付材料和最终检查 |

## 8. 里程碑与检查门禁

| 里程碑 | 完成条件 | 对应任务 |
|---|---|---|
| M1 工程基线可运行 | 依赖安装、类型检查、基础测试通过 | T01 |
| M2 Gateway 可用 | DeepSeek 直连非空，指标可读取 | T02 |
| M3 Agent 本地可用 | PI 会话、状态机、查询和 SSE 单测通过 | T03-T07 |
| M4 容器化组件就绪 | Agent 镜像、Prometheus、Grafana 可用 | T08-T10 |
| M5 四容器集成通过 | 四服务健康、依赖顺序正确 | T11 |
| M6 真实链路通过 | 同步、异步、SSE、指标和 Panel 全部验证 | T12 |
| M7 交付完成 | README、check.md、截图、脱敏检查完成 | T13 |

## 9. 执行期间的质量门禁

每个工作包完成后至少执行以下检查：

| 类别 | 最低检查 |
|---|---|
| TypeScript | 类型检查通过，构建产物可启动 |
| 单元测试 | 本工作包新增逻辑有测试或可复现检查 |
| HTTP | 状态码、响应字段和错误分支符合设计 |
| 状态一致性 | POST、GET、SSE 使用同一运行记录 |
| 安全 | 日志、测试快照和构建产物无密钥 |
| Docker | 配置可解析，镜像版本固定，构建上下文精简 |
| 观测 | 新增业务行为有真实指标或其明确说明 |

## 10. 外部前置条件

开始真实端到端验收前需要：

1. 本机可访问 DeepSeek `https://api.deepseek.com`。
2. 本机提供有效的 DeepSeek `OPENAI_API_KEY`，只需写入本地 `.env`。
3. 本机可拉取 LiteLLM、Prometheus、Grafana 和 Node.js 基础镜像。
4. 端口 4000、8080、9090、8765 可用；8765 冲突时使用 8766。
5. 允许 Docker 构建 Agent 镜像并运行四个容器。

缺少真实上游密钥时，可以完成 T01-T11 和自动化测试，但不能完成 T12 的真实 DeepSeek 链路验收。

## 11. 风险与控制

| 风险 | 影响 | 控制措施 |
|---|---|---|
| `deepseek-flash` 与 PI 的请求参数兼容性存在差异 | 模型调用失败或空回答 | T02 先直连验证，T03 再经 PI 验证；只启用必要兼容参数 |
| LiteLLM 指标名称与预期不同 | Dashboard 查询为空 | T02/T09 读取真实 `/metrics` 后确定 PromQL |
| SSE 长连接资源泄漏 | 容器内存增长 | 心跳、终态关闭、断开清理、连接数限制和测试 |
| 文件存储并发写入冲突 | 运行状态或事件损坏 | 单运行串行写入、原子快照、先持久化后广播 |
| 上游请求超时或重复计费 | 任务挂起或重复运行 | 明确两类超时，重启不自动重试 `running` 任务 |
| 8765 端口被占用 | Grafana 无法启动 | 通过 `GRAFANA_PORT` 切换 |
| 镜像体积过大 | 构建和启动缓慢 | 多阶段构建、精简运行依赖、`.dockerignore` |

## 12. 最终完成记录

| 检查项 | 最终结果 |
|---|---|
| TypeScript 类型检查与构建 | 通过 |
| 自动化测试 | 26 项通过 |
| 四容器健康 | `gateway`、`agent`、`prometheus`、`grafana` 全部 `healthy` |
| Prometheus targets | `gateway`、`agent`、`prometheus` 全部 `UP` |
| DeepSeek 真实调用 | Gateway 和 Agent 均返回非空回答 |
| 同步/异步/SSE | 全部通过；SSE 状态、增量、终态和重放已验证 |
| Grafana | 数据源健康，四个面板加载，至少三个面板非零 |
| 重建复验 | `down` 后保留数据卷重建成功，随后再次完成真实调用 |
| 安全检查 | Git 和构建上下文未包含 `.env` 或真实密钥 |
| GHCR 代理测速 | `ghcr.nju.edu.cn` 在当前网络下明显快于 `ghcr.1ms.run` |

可复现的验收细节、运行 ID、指标值和截图索引见仓库根目录 [`check.md`](../check.md)。
