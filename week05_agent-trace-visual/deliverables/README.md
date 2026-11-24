# Pi 轨迹可视化器

本地只读的 Pi Agent 对话轨迹可视化应用。它由 Pi 官方扩展、版本化 Trace 文件和 Vue 可视化页面组成。

## 当前状态

当前为架构师交付的代码框架：

- npm workspaces：`shared`、`backend`、`frontend`
- Pi 扩展入口骨架：`backend/src/extension/index.ts`
- Fastify 本地 API 骨架：`backend/src/server/`
- Trace schema：`shared/src/index.ts`
- Vue 页面、路由和 Pinia 骨架：`frontend/src/`

业务采集、历史索引、时间轴和详情交互由后续 TASK 实现。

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

当前扩展入口为无副作用骨架，轨迹采集将在 TASK-001 实现。

## Python 约束

首版不包含 Python 后端。若后续新增 Python 脚本或服务，必须使用：

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

不得依赖全局 Python 或 Conda 环境。
