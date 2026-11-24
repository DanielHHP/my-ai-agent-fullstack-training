# 技术决策清单

| 编号 | 决策项 | 决策 | 理由 | 影响范围 |
|---|---|---|---|---|
| TD-001 | 架构形态 | 单体架构 | 本地单用户，避免分布式基础设施 | 全部 |
| TD-002 | 运行时 | Node.js >= 22.19，开发环境使用 Node 24 | 与 Pi 1.5.2 要求一致，扩展和本地 API 共用 TypeScript | M01-M03 |
| TD-003 | 语言 | TypeScript strict | 需求明确要求类型检查，减少 Pi 事件和 API 漂移 | 全部 |
| TD-004 | 仓库组织 | `deliverables` npm workspaces：`shared`、`backend`、`frontend` | 共享类型并保持前后端独立构建 | 全部 |
| TD-005 | Pi 集成 | Pi 官方 TypeScript Extension API | 满足不修改/fork Pi 核心 | M01 |
| TD-006 | 持久层 | 版本化 JSON 文件，不使用关系型数据库 | 本地只读 Trace、无事务和并发写入需求 | M02、M03 |
| TD-007 | 数据校验 | Zod schema + TypeScript 类型推导 | 运行时校验文件/API，编译期保持类型 | M02-M05 |
| TD-008 | 本地 API | Fastify 5 + JSON REST | 轻量、类型友好、可同时托管静态前端 | M03 |
| TD-009 | 前端框架 | Vue 3 + TypeScript + Vite + Pinia + Vue Router | 符合交付技能默认规范，适合复杂交互状态 | M04、M05 |
| TD-010 | UI 基础组件 | Element Plus | 提供可访问的按钮、抽屉、输入与标签 | M04、M05 |
| TD-011 | 时间轴渲染 | 自定义 DOM/SVG 视图，不引入重型图表框架 | 精确控制真实/等宽、并行和虚拟化语义 | M04 |
| TD-012 | API 风格 | 只读 REST，根路径 `/api/v1`，成功 `{ data, meta? }`，失败 `{ error }` | 首版无写入和实时推送，便于验证与复用 | M03-M05 |
| TD-013 | 本地安全 | 服务绑定 `127.0.0.1`；Host 白名单；固定 Trace 根目录；无 CORS | 防止局域网访问和任意文件读取 | M01、M03 |
| TD-014 | 脱敏策略 | 捕获时摘要化，API 原始数据再次脱敏；原始内容默认折叠 | 双层防护，避免客户端疏忽 | M01、M02、M05 |
| TD-015 | 测试 | Vitest；Vue Test Utils；Playwright | 覆盖领域规则、组件交互和端到端只读流程 | M01-M06 |
| TD-016 | 包管理与版本 | npm；关键依赖锁定精确版本并提交 lockfile | 可复现安装与构建 | 全部 |
| TD-017 | 部署 | 单机 npm 启动；生产由 Fastify 托管 `frontend/dist` | 无容器/数据库依赖；容器化作为 P1 | M03、M06 |
| TD-018 | 时间来源 | 墙钟用于展示时间，单调时钟用于持续时间 | 防止系统时间调整导致负时长 | M01、M02 |
| TD-019 | Python 环境 | 首版不引入 Python；若后续新增 Python 脚本或服务，统一使用 `python -m venv` 创建项目内虚拟环境 | 满足用户新增约束并隔离系统/全局依赖 | 后续 Python 工具链 |

## 命名约定

- npm scope：`@pi-trace-visual/*`。
- TypeScript 类型、字段和 API JSON 使用 `camelCase`。
- 文件名使用 `PascalCase.vue`；普通 TS 模块使用 `kebab-case.ts`。
- API 路径使用小写复数名词。
- Trace 数据版本目录：`v1`。
- 状态枚举只使用已确认值，不使用自由文本。

## 明确不采用

- 不引入 MySQL、Redis、Kafka 或 ORM。
- 不引入 Spring Boot；Pi 扩展与本地服务均为 Node/TypeScript。
- 不引入实时 WebSocket/SSE。
- 不引入页面文件上传和任意路径 API。
- 不允许前端直接读取 Pi session 文件。
- 不混用 Conda 或全局 Python 作为项目运行环境。
