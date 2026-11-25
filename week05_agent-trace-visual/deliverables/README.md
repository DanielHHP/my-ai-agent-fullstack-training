# Pi 轨迹可视化器

Pi 轨迹可视化器是一个本机只读应用：Pi 扩展将 Agent 生命周期采集为版本化
Trace，Fastify 服务提供本地 JSON API，Vue 页面展示 Trace 汇总、Turn 时间轴、
模型/工具调用详情、安全 raw、搜索、筛选和折叠。

## 当前完成状态

TASK-001 至 TASK-004 已完成，当前交付版本为 `0.1.0`。

- Pi 1.5.2 官方扩展采集、Trace schema v1、原子持久化和脱敏已通过真实运行验收。
- Session/Trace 导航、汇总、真实比例/等宽时间轴、并行与父子关系已实现。
- 模型/工具详情、TTFT、Token、安全 raw、搜索、筛选、Turn/Tool Call 折叠已实现。
- 内置默认示例包含 2 Turn、2 模型调用、3 工具调用，覆盖成功、失败、取消和并行。
- 50 Turn / 500 Call 与 2000 Call 浏览器场景已验证；2000 Call 使用分段渲染。
- Playwright 自带 webServer，使用内置 API fixture，不依赖手工服务、真实 Provider
  或 `/tmp` 数据。

当前没有实时刷新、上传接口或视口级虚拟化。详细限制见本文末尾。

## 环境要求

- Node.js `^22.22.2`、`^24.15.0` 或 `>=26`；仓库 `.nvmrc` 固定为 `24.19.0`
- npm 与 lockfile 配套安装
- Pi 1.5.x；真实采集基线为 Pi 1.5.2
- Chromium 浏览器；Playwright 优先使用
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE`，未设置时可使用已安装的 Google Chrome，
  最后回退到 Playwright Chromium

首版不需要数据库、Docker、Redis、消息队列或公网服务。

## 安装

在交付目录执行：

```bash
cd deliverables
npm ci
```

需要修改依赖时也可使用：

```bash
npm install
```

## 开发启动

```bash
npm run dev
```

该命令先构建共享包，再同时启动：

- Fastify API：`http://127.0.0.1:8787`
- Vite 前端：`http://127.0.0.1:5173`

## 生产式本地启动

```bash
npm run build
npm start
```

打开 `http://127.0.0.1:8787`。Fastify 从 `frontend/dist` 托管构建产物，
页面与 API 同源。`/traces/*` 与 `/examples/*` 深链刷新会回退到
`index.html`；不存在的 `/api/*` 仍返回 JSON 错误。

## 离线打开默认示例

默认示例随服务内置，不读取 `PI_TRACE_VISUAL_DIR`，也不读写真实 Trace 目录：

```text
http://127.0.0.1:8787/examples/default
```

示例页面只请求 `GET /api/v1/examples/default`，不会请求工作区、Session、
真实 Trace 或 raw API。示例 `rawRef` 均为 `null`，Raw Viewer 显示不可用状态。

页面支持：

- 汇总、压缩总览和 Turn 时间轴；
- 压缩总览使用模型/工具水平双轨，模型条内部显示 TTFT 占比；
- 总览下方按 Turn 分组的瀑布列表逐行展示调用概要和时间；
- 真实时长/等宽步骤切换；
- 模型与工具详情、有证据的父子关系；
- 搜索、类型/状态筛选；
- Turn 折叠和 Tool Call 折叠；
- 390px 导航抽屉与详情抽屉。

## 启用 Pi 扩展并采集真实轨迹

开发阶段直接加载 TypeScript 扩展：

```bash
pi --extension /absolute/path/to/deliverables/backend/src/extension/index.ts
```

扩展和可视化服务必须使用同一个数据根目录。例如：

```bash
export PI_TRACE_VISUAL_DIR="$HOME/.pi/agent/trace-visual"
pi --extension /absolute/path/to/deliverables/backend/src/extension/index.ts
```

在另一个终端启动服务时保持同一环境变量：

```bash
cd deliverables
npm run build
PI_TRACE_VISUAL_DIR="$HOME/.pi/agent/trace-visual" npm start
```

扩展只采集启用后、当前活动分支的 Pi 会话；不迁移扩展启用前的原始 Session，
也不保存完整 system prompt、Provider 凭据或认证文件。

### 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PI_TRACE_VISUAL_DIR` | `~/.pi/agent/trace-visual` | 扩展写入、服务读取的根目录 |
| `PI_TRACE_VISUAL_DEBUG` | 未设置 | 设为 `1` 时扩展输出不含正文的采集/持久化诊断 |
| `PI_TRACE_MAX_RAW_BYTES` | `262144` | 单次 raw 读取/截断上限 |
| `TRACE_DETAIL_CACHE_SIZE` | `20` | 规范化 Trace 缓存容量 |
| `PORT` | `8787` | 本地服务端口 |
| `LOG_LEVEL` | `info` | Fastify/Pino 日志级别 |

Host 固定绑定 `127.0.0.1`，不能通过环境变量切换到公网地址。

## 历史 Trace 自动扫描

服务启动后按以下目录自动扫描：

```text
${PI_TRACE_VISUAL_DIR}/v1/sessions/<sessionId>/<traceId>.trace.json
${PI_TRACE_VISUAL_DIR}/v1/raw/<traceId>/<callId>.raw.json
```

刷新页面即可看到新 Trace。单个 JSON 损坏、schema 主版本不支持或违反不变量时，
该文件只产生非阻断 `catalogWarnings`，其他有效 Trace 仍可浏览。服务不会删除、
重命名或压缩用户 Trace。

## 安全与 raw 限制

- 服务只接受本机 Host，并固定绑定回环地址。
- API 不接受文件路径参数；ID 使用白名单校验。
- raw 只读取当前 Trace/Call 推导出的 expected `rawRef`，并校验根目录、符号链接、
  schemaVersion 和文档内 callId。
- raw 默认折叠，用户主动展开后才请求；成功与错误响应均为 `no-store`。
- 捕获与 API 双层脱敏认证头、Cookie、密钥、密码和环境变量值。
- raw 最大读取 256 KB；超限返回截断标记，不静默丢弃。
- UI 不使用 `v-html`，API 文本与 JSON 均按文本渲染。

规则脱敏不能保证识别所有业务自定义秘密。请避免在真实工具输出中处理凭据。

## 兼容与升级策略

- 支持 Pi `>=1.5.0 <2.0.0`，Pi 1.5.2 是实测基线。
- 当前 Trace schema 主版本固定为 `v1`。
- 增加可选字段不提升主版本；字段语义或类型破坏性变化才提升主版本。
- 新主版本使用新 schema 解析器和新目录，不原地覆盖 v1 文件。
- 跨 Pi 大版本升级必须重新执行真实采集、历史导入和浏览器验收。

## 测试、覆盖率与 E2E

完整门禁：

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
npm run test:coverage
```

仅运行单个工作区：

```bash
npm run test:coverage --workspace @pi-trace-visual/backend
npm run test:coverage --workspace @pi-trace-visual/frontend
npm run test:e2e --workspace @pi-trace-visual/frontend
```

覆盖率阈值：

- 行覆盖率 >= 80%
- 分支覆盖率 >= 70%
- 函数与语句覆盖率 >= 80%

Playwright 配置会在测试前自动构建并启动服务，结束后关闭服务。测试使用内置
API fixture，不依赖 `/tmp` 手工数据或真实模型调用。可用以下变量显式选择 Chrome：

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE="/absolute/path/to/chrome" npm run test:e2e
```

## Python 环境约束

首版不使用 Python。若后续新增 Python 脚本或服务，必须在项目内创建隔离环境：

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

不得依赖全局 Python 或 Conda 环境。

## 设计与交付说明

- 产品设计与数据契约入口：`../design/README.md`
- 最终实现与代码边界：[`../design/09-final-implementation.md`](../design/09-final-implementation.md)
- 测试覆盖率：[`../check/06-coverage.md`](../check/06-coverage.md)
- 交付汇总：[`../check/07-delivery.md`](../check/07-delivery.md)
- 需求追溯：[`../check/01-traceability-matrix.md`](../check/01-traceability-matrix.md)
- 演示截图：[`../check/assets/`](../check/assets/)

## 已知限制

| 等级 | 限制 | 影响 |
|---|---|---|
| Major | 2000 Call 使用每段最多 400 Call 的分段渲染，尚未实现视口级虚拟化 | 单段仍渲染 400 行；极慢设备滚动成本高于真正虚拟列表 |
| Major | 无实时刷新 | 新 Trace 需要刷新页面或重新进入导航 |
| Minor | 无文件上传 | 只自动扫描配置目录，不提供任意文件导入 |
| Minor | 示例 raw 固定不可用 | 示例用于交互验证，不携带原始工具正文 |
| Minor | 脱敏为规则匹配 | 无法保证识别业务自定义秘密 |

以上限制不改变 Trace schema v1 或已冻结产品决策。
