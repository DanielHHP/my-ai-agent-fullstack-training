# 功能模块拆分

## 1. 拆分原则

单体架构按职责边界拆分，避免将 Pi 事件适配、Trace 领域规则、文件目录管理和 UI 交互耦合。模块名称和标识作为所有设计文档的权威来源。

| 模块标识 | 模块名称 | 职责 | 主要代码边界 | 关联功能 |
|---|---|---|---|---|
| M01 | Capture | 订阅 Pi 生命周期事件，维护内存 TraceBuilder，生成安全、完整的 TraceRecord | `backend/src/extension/` | F-01 |
| M02 | Trace Contract | 定义 schema、枚举、校验、统计和脱敏规则 | `backend/src/domain/`、`shared/src/` | F-02、F-07 |
| M03 | Catalog | 限定数据根目录，扫描 Trace 文件，构建 Session/Trace 索引和只读查询 | `backend/src/catalog/`、`backend/src/server/` | F-03、F-04 |
| M04 | Trace Visualization | 展示导航、汇总、总览轨道、Turn 分组瀑布图、两种时间模式和关系 | `frontend/src/features/trace/` | F-04、F-05 |
| M05 | Call Inspection | 展示调用详情、脱敏原始内容、筛选、搜索和折叠状态 | `frontend/src/features/call/` | F-06、F-08 |
| M06 | Demo & Quality | 示例 fixture、页面状态、组件/E2E 测试和交付文档支撑 | `shared/fixtures/`、`frontend/tests/`、仓库文档 | F-09、F-10 |

## 2. 模块关系

```text
Pi events
   │
   ▼
M01 Capture ──使用──> M02 Trace Contract
                              │
                              ▼ 写入版本化文件
                       本地 Trace Store
                              │
                              ▼
                       M03 Catalog / API
                              │ HTTP JSON
                              ▼
                       M04 Trace Visualization
                              │
                              ▼
                       M05 Call Inspection

M06 Demo & Quality 横切验证 M01-M05
```

## 3. 依赖规则

- M01 只能依赖 M02 的 schema、枚举和脱敏函数，不直接依赖前端。
- M03 只能访问配置的数据根目录，不根据客户端传递的绝对路径读取文件。
- M04、M05 只通过 `/api/v1` 访问数据，不直接读取本地文件。
- M02 不得依赖 Vue、Fastify 或 Pi 运行时；共享契约保持纯 TypeScript。
- M06 可以使用 M01-M05 的公开接口，不复制内部实现。

## 4. 与工作包映射

| 工作包 | 模块 |
|---|---|
| WP-001 | M01、M02 |
| WP-002 | M02、M03 |
| WP-003 | M03、M04 |
| WP-004 | M04 |
| WP-005 | M05 |
| WP-006 | M05 |
| WP-007 | M01-M06 |
| WP-008 | M06 |
