# 技术栈设计

## 1. 总览

| 层 | 技术 | 版本策略 | 用途 |
|---|---|---|---|
| 运行时 | Node.js | `>=22.19` | Pi 扩展与本地 API |
| 包管理 | npm workspaces | 随 Node | 多包依赖与统一脚本 |
| 语言 | TypeScript | 精确锁定 | 全栈类型安全 |
| Pi 扩展 | `@earendil-works/pi-coding-agent` API | 首版支持 1.5.x | 事件订阅与轨迹采集 |
| Trace 校验 | Zod | 精确锁定 | schema 与运行时校验 |
| 本地 API | Fastify 5 | 精确锁定 | REST 与静态文件托管 |
| 前端 | Vue 3 | 精确锁定 | 页面与交互 |
| 构建 | Vite | 精确锁定 | 开发服务器与生产构建 |
| 路由 | Vue Router 4 | 精确锁定 | Trace 页面路由 |
| 状态 | Pinia | 精确锁定 | Trace、筛选、折叠和选中状态 |
| HTTP | Axios | 精确锁定 | 统一 API 封装 |
| UI | Element Plus | 精确锁定 | 基础交互组件 |
| 单元测试 | Vitest | 精确锁定 | 领域与前端逻辑 |
| 组件测试 | Vue Test Utils | 精确锁定 | Vue 组件交互 |
| E2E | Playwright | 精确锁定 | 示例打开与核心只读流程 |

具体版本在代码框架 `package.json` 和 lockfile 中锁定。

## 2. Python 环境约束

首版后端、Pi 扩展、构建和测试均使用 Node.js/TypeScript，不引入 Python 运行时。若后续确实新增 Python 脚本或服务，必须在项目目录内使用：

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

禁止把依赖安装到全局 Python 或使用 Conda 环境。

## 3. 运行时边界

```text
Pi process
  └─ Trace extension (TypeScript)
       └─ writes versioned JSON files

Local process
  ├─ Fastify API
  ├─ Trace catalog/cache
  └─ static Vue production assets

Browser
  └─ Vue application
```

- Pi 扩展不启动长期后台服务。
- 本地 API 不调用模型。
- 前端不访问文件系统。
- 首版无外部网络依赖。

## 4. 数据库与中间件

不使用关系型数据库、Redis、Kafka、RabbitMQ 或对象存储。`config/middleware.example.yaml` 保留为通用模板，但不注入本项目。

## 5. 兼容策略

- Pi 版本写入每条 Trace 的 `meta.piVersion`。
- 扩展事件适配集中在 M01 的 `extension/event-mapper.ts`。
- Trace schema 主版本决定目录和解析器：`v1`。
- 读取未知主版本时返回 `UNSUPPORTED_TRACE_VERSION`，不猜测转换。
- 升级 Pi 大版本必须重新执行真实采集集成测试。
