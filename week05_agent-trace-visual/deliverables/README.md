# Pi 轨迹可视化器

本地只读的 Pi Agent 对话轨迹可视化应用。它由 Pi 官方扩展、版本化 Trace 文件和 Vue 可视化页面组成。

## 当前状态

当前为架构师框架加 TASK-001 数据基础实现：

- npm workspaces：`shared`、`backend`、`frontend`
- Pi 官方扩展轨迹采集：`backend/src/extension/index.ts`
- TraceBuilder、脱敏、汇总与不变量：`backend/src/domain/`
- 原子 Trace 持久化与受限路径：`backend/src/persistence/`、`backend/src/catalog/`
- Fastify 只读 API：`backend/src/server/`
- 共享 Trace schema：`shared/src/index.ts`
- Vue 页面、路由和 Pinia 骨架：`frontend/src/`

时间轴、详情、搜索折叠和示例由后续 TASK 实现。

## 环境要求

- Node.js >= 22.19，推荐 24
- npm
- Pi 1.5.x（真实采集需要）

## 安装与开发

```bash
npm install
npm run build
npm run typecheck
npm run test
npm run lint
npm run dev
```

后端覆盖率：

```bash
npm run test:coverage --workspace @pi-trace-visual/backend
```

## 生产式本地启动

```bash
npm run build
npm start
```

服务监听 `127.0.0.1:8787`。

## Pi 扩展

开发阶段可使用：

```bash
pi --extension /absolute/path/to/deliverables/backend/src/extension/index.ts
```

当前扩展已实现 TASK-001 的数据采集，默认写入 `~/.pi/agent/trace-visual/v1/`。
设置 `PI_TRACE_VISUAL_DEBUG=1` 可在采集或持久化失败时输出不含正文的诊断信息。

## Python 约束

首版不包含 Python 后端。若后续新增 Python 脚本或服务，必须使用：

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

不得依赖全局 Python 或 Conda 环境。
