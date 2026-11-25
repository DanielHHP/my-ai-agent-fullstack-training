# 最终设计与实现说明

| 项目 | 内容 |
|---|---|
| 版本 | 0.1.0 |
| 实现日期 | 2026-11-25 |
| 架构 | 单体、本机只读 |
| Trace schema | v1 |
| Pi 兼容 | `>=1.5.0 <2.0.0`，实测 Pi 1.5.2 |

## 1. 实现边界

交付工程位于 `deliverables/`：

- `shared/`：Trace schema、API DTO、不变量校验。
- `backend/src/extension/`：Pi 官方 Extension API 采集入口。
- `backend/src/domain/`：TraceBuilder、脱敏、汇总。
- `backend/src/persistence/`：原子 Trace/raw 持久化。
- `backend/src/catalog/`：历史文件扫描、受控 raw 读取。
- `backend/src/examples/`：内置默认示例。
- `backend/src/server/`：Fastify 本地 API 和前端静态托管。
- `frontend/src/`：Vue 三栏页面、Pinia 状态、时间轴和详情交互。
- `frontend/src/test/factories/`：共享测试数据工厂。
- `frontend/e2e/`：自包含 Playwright 验收。

## 2. Trace 数据流

```text
Pi 1.5.x lifecycle events
  → TraceBuilder（内存聚合、脱敏、不变量）
  → atomic JSON v1 persistence
  → TraceCatalog scan/normalize/summary
  → Fastify JSON API
  → Vue summary + timeline + call detail
```

派生汇总不从文件读取人工缓存值。后端 `summarizeTrace` 与前端
`deriveTraceSummary` 都基于完整 Trace 计算；筛选、搜索和折叠只改变可见调用。

## 3. 默认示例

`backend/src/examples/default-trace.ts` 是生产内置示例，不依赖测试 fixture：

- 2 Turn、2 模型调用、3 工具调用。
- `read` 成功、`bash` 失败、`write` 取消。
- `read` 与 `bash` 时间重叠，形成有证据的并行组。
- 3 个显式 `parentCallId`/`nestedCalls` 父子关系。
- 所有 `rawRef` 为 `null`，不读取 raw 文件。
- 每次请求复制记录并重新派生 summary，避免跨请求可变状态。

`GET /api/v1/examples/default` 直接返回该 TraceView。示例路由位于 Catalog 之前，
测试通过抛错型 Catalog 证明该请求不访问真实数据根目录。加载或 schema 校验失败时
统一返回 `EXAMPLE_LOAD_FAILED` JSON envelope。

## 4. 前端加载路径

`/examples/default` 使用 `traceStore.loadExample()`，只调用示例 API：

- 不调用 `/workspaces`、`/sessions`、`/traces/*`。
- 导航面板显示静态“示例模式”。
- 页面显示“示例数据”标识。
- raw 控件禁用并明确说明示例不提供 raw。
- 时间轴、详情、搜索、筛选、折叠和响应式抽屉复用真实 Trace 组件。

真实 Trace 路由仍先加载 Catalog，再读取 `/traces/:traceId`。从示例切换到真实轨迹时
才按需加载 Catalog，避免示例页面产生真实目录请求。

## 5. 性能实现

| 规模 | 策略 | 结果 |
|---|---|---|
| 500 Call / 50 Turn | 完整 DOM 渲染 | 已验证 500 行可滚动、可选择、可切模式 |
| 2000 Call | 每段最多 400 Call 的分段导航 | 5 段，末段 `call-1999` 可达，汇总仍为 2000 |

2000 Call 尚未实现视口级虚拟化。当前“数据不丢失”由分段覆盖和 `1999` 末项用例证明；
“仍可使用”由分段导航、Tool Call 折叠和汇总保持证明。该项保留为 Major 已知限制。

压缩总览采用独立的模型/工具水平双轨。模型条使用深色前缀块绘制 TTFT 占模型生成耗时的
比例；等宽模式只将完整调用条等宽化，TTFT 子块继续按真实时间占比绘制。总览下方按 Turn
分组展示瀑布列表行，每行包含调用概要、开始时间和真实持续时间条；TTFT 子块不出现在列表行中。

## 6. 安全实现

- Host 白名单和 `127.0.0.1` 绑定。
- Trace/raw 路径由服务端计算，不接受客户端路径。
- expected rawRef 精确绑定、`realpath` 根目录校验、符号链接拒绝。
- raw schemaVersion、callId 跨文档匹配校验。
- raw 成功/错误响应 `no-store`。
- 捕获和读取双层脱敏；错误消息不返回文件路径或正文。
- UI 无 `v-html`，raw 使用转义文本和受控 JSON 字符串化。

## 7. 兼容和演进

Trace schema 主版本保持 v1。新增 `TraceView.isExample?: boolean` 属于可选字段，
不改变已有真实 Trace 文件或 v1 主版本。未来破坏性变更必须新增解析器和新 schema
目录；Pi 大版本升级必须重新执行真实采集和浏览器验收。

## 8. 验证入口

```bash
cd deliverables
npm ci
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:coverage
npm run test:e2e
```

验收证据：

- `check/06-coverage.md`
- `check/07-delivery.md`
- `check/01-traceability-matrix.md`
- `check/assets/task-004-*.png`
- `frontend/e2e/task-003.spec.ts`
- `frontend/e2e/task-004.spec.ts`
