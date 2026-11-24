# 部署与运行设计

## 1. 部署形态

首版是单机本地应用，不提供公网部署和容器编排：

```text
Developer machine
├── Pi 1.5.x process
│   └── trace extension writes to ~/.pi/agent/trace-visual/v1
└── Trace Visualizer process
    ├── Fastify API on 127.0.0.1:8787
    └── serves frontend/dist on the same origin
```

## 2. 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PI_TRACE_VISUAL_DIR` | `~/.pi/agent/trace-visual` | 扩展写入、服务读取的根目录 |
| `PORT` | `8787` | 本地服务端口 |
| `TRACE_DETAIL_CACHE_SIZE` | `20` | 规范化 Trace LRU 容量 |
| `PI_TRACE_MAX_RAW_BYTES` | `262144` | raw payload 截断上限 |
| `LOG_LEVEL` | `info` | 服务日志级别 |

Host 固定为 `127.0.0.1`，不允许通过环境变量改为 `0.0.0.0`。

## 3. 本地启动

```bash
cd deliverables
npm ci
npm run build
npm run start --workspace backend
```

开发：

```bash
cd deliverables
npm install
npm run dev --workspace backend
npm run dev --workspace frontend
```

## 4. Pi 扩展启用

开发/验证可直接使用：

```bash
pi --extension /absolute/path/to/deliverables/backend/src/extension/index.ts
```

全局安装时，将扩展入口放到 Pi 可发现的扩展目录，或将路径写入 Pi settings。扩展不启动额外进程，不访问网络。

## 5. 生产模式

- `frontend` 生成静态 `dist/`。
- `backend` Fastify 使用 `@fastify/static` 托管前端资源。
- 页面和 API 同源，不需要 CORS。
- Fastify 对 `/traces/*` 和 `/examples/*` 的未匹配 GET 请求返回 `index.html`，保证深链刷新；纯 API 和未知路径仍返回 JSON 404。
- 所有数据源路径由服务端配置，前端只能传 traceId/sessionId。
- 无数据库迁移；启动时重建文件索引。

## 6. 启动与就绪检查

1. 验证数据根目录存在或可创建。
2. 验证根目录不是文件系统根目录、主目录或 Pi 认证目录。
3. 启动目录扫描，但扫描失败不阻止服务健康检查。
4. `GET /healthz` 返回 `{ "status": "ok" }`。
5. 前端请求 `/api/v1/meta` 后进入加载态。

## 7. 日志

- 使用 Fastify/Pino 结构化日志。
- 记录 requestId、路由、状态码、耗时和错误码。
- 不记录 raw content、工具参数原文、认证头或完整路径。
- Pi 扩展写入本地诊断日志时同样只记录文件名、事件类型和错误码。

## 8. 依赖与可复现性

- 使用 npm workspaces 与 lockfile。
- Node.js 版本 `.nvmrc` 固定为 `24`，最低运行时 `22.19`。
- 关键依赖使用精确版本，不使用 `*` 或 `latest`。
- 不在项目中使用 Python；若后续新增 Python，必须执行 `python -m venv .venv` 并在虚拟环境中安装依赖。

## 9. 容器化

首版不交付 Docker 为硬验收项。容器化会引入文件挂载和本机 Host 限制，不符合首版简单启动目标。后续若引入：

- 仍只绑定 `127.0.0.1` 或显式用户选择。
- Trace 根目录使用只读挂载。
- 不在镜像中打包真实 Trace、认证文件或密钥。

## 10. 备份与恢复

- Trace 文件由用户自行备份；应用提供只读访问。
- 应用不在启动或扫描时删除、重命名或压缩用户文件。
- 缓存损坏时重启重建。
- 文件格式升级使用新 schema 目录，不原地覆盖 v1。
