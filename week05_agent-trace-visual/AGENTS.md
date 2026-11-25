# AGENTS.md

本文件适用于整个仓库。后续维护、扩展和验收应优先保持需求、设计、实现、测试与交付
证据之间的一致性。

## 1. 项目概览

Pi 轨迹可视化器是一个本机只读应用：

- `deliverables/backend/`：Pi 官方扩展、Trace 构建、持久化、Catalog、raw API 和本地服务。
- `deliverables/frontend/`：Vue 3 + TypeScript 页面、轨迹图、详情和交互。
- `deliverables/shared/`：Trace schema、DTO 与前后端共享类型。
- `report/`：面向读者的验收报告、复杂 Trace 证据、自动截图和轨迹图说明。

首版为单体应用，使用 npm workspaces。若新增 Python，必须使用 `python -m venv .venv`
管理依赖，不得依赖全局 Python 或 Conda。

## 2. 文档资产目录

### 2.1 需求与产品分析

| 路径 | 作用 | 维护规则 |
|---|---|---|
| `docs/original-requirements.md` | 原始需求输入 | **只读**，不得改写、脱敏或格式化 |
| `requirements/original-requirements.md` | 原始需求副本/输入 | **只读**，与 docs 版本保持原文一致 |
| `docs/product-requirements-analysis.md` | PM 产品需求分析、规则、验收推导 | 需求澄清后更新；不得替代原始需求 |
| `check/01-requirements.md` | 需求理解与确认摘要 | PM 阶段产物 |
| `check/01-product-decisions.md` | 已确认产品决策 | 决策变更时保留依据并更新结论 |
| `check/01-rules-extracted.md` | 从原始需求提取的规则 | 与需求分析同步维护 |
| `check/01-traceability-matrix.md` | 需求 → 设计 → 代码 → 测试追溯 | 新增功能或验收项时必须更新 |

冲突处理顺序：

1. `docs/original-requirements.md`
2. 已确认的产品决策
3. `docs/product-requirements-analysis.md`
4. 设计与实现

### 2.2 设计与技术方案

| 路径 | 作用 |
|---|---|
| `design/README.md` | 设计文档入口和命名约定 |
| `design/01-tech-stack.md` | 技术栈 |
| `design/02-system-architecture.md` | 系统边界、模块与数据流 |
| `design/03-database-design.md` | Trace/raw 文档模型与约束 |
| `design/04-api-design.md` | API 契约与错误码 |
| `design/05-frontend-design.md` | 页面、组件、状态和时间轴设计 |
| `design/07-deployment-design.md` | 本地运行与部署边界 |
| `design/08-security-design.md` | 路径、raw、脱敏和 XSS 防护 |
| `design/09-final-implementation.md` | 最终实现、验证入口和已知限制 |
| `design/_design-context.md` | 跨文档事实、决策和索引 |
| `design/_module-split.md` | 模块拆分 |
| `design/_technical-decisions.md` | 技术决策 |

修改行为前先检查设计。若实现需要偏离已确认设计，应先更新设计并说明原因，不能只改代码。

### 2.3 计划、工作包与任务

| 路径 | 作用 |
|---|---|
| `plans/TASK-SUMMARY.md` | TASK 总览和依赖链 |
| `plans/TASK-*.md` | TASK 目标、范围、风险和验收 |
| `plans/WP-*.md` | 可独立交付的工作包 |
| `plans/DES-*.md` | TASK 级详细设计 |
| `plans/*-template.md` | 后续 TASK/WP 的模板 |

已完成 TASK 的历史范围和验收结论应保留。新增需求使用新 TASK/WP 或明确的补全工作包，
不要重写旧任务来制造“一开始就是这样”的假象。

### 2.4 质量、测试与交付审查

| 路径 | 作用 |
|---|---|
| `check/00-env/` | 路径、架构、关键指标和流水线状态 |
| `check/02-design.md` | 设计检查单 |
| `check/03-framework.md` | 框架交付检查 |
| `check/04-review*.md` | 设计符合性审查 |
| `check/05-quality*.md` | 代码质量审查 |
| `check/06-coverage*.md` | 测试覆盖率 |
| `check/07-delivery.md` | 最终交付摘要和限制 |
| `check/assets/task-*` | 分 TASK 的工程验收截图 |

`check/` 是工程审查证据，不是产品使用手册。更新实现后应同步刷新受影响的检查表、覆盖率、
追溯矩阵和交付摘要。

### 2.5 验收报告与演示资产

| 路径 | 作用 | 维护规则 |
|---|---|---|
| `report/acceptance-report.md` | 主验收报告 | 包含运行步骤、硬性验收项、截图和结论 |
| `report/trajectory-chart-guide.md` | 轨迹图信息、设计思路与实现说明 | 视觉或布局变化时同步更新 |
| `report/capture-screenshots.mjs` | 真实页面截图生成脚本 | 启动构建产物和报告 Trace，自动校验页面 |
| `report/assets/` | 6 张报告验收截图及校验值 | 由脚本生成，不手工改图 |
| `report/assets/README.md` | 截图清单与检查要求 | 截图场景变更时更新 |
| `report/assets/SHA256SUMS` | 截图完整性校验 | 图片变化后重新生成 |
| `report/demo-workspace/` | 复杂 Trace 的可复现演示工程 | **故意包含测试失败**，不是产品缺陷 |
| `report/trace-data/` | Pi 1.5.2 真实采集的 Trace/raw 证据 | 不手工编辑 JSON |
| `report/trace-data/README.md` | Trace 规模、生成步骤和目录说明 | 更换 Trace 时同步更新 |
| `report/trace-data/verify.mjs` | Trace 完整性、时间顺序、raw 和敏感模式校验 | 数据结构变化时同步调整 |
| `report/trace-data/SHA256SUMS` | Trace/raw 完整性校验 | Trace 变化后重新生成 |

`check/assets/` 与 `report/assets/` 用途不同：

- `check/assets/` 记录各 TASK 的工程验收过程。
- `report/assets/` 是当前主验收报告的稳定截图集。
- 不要把两类截图混放或互相覆盖。

## 3. 常用维护命令

### 3.1 工程门禁

```bash
cd deliverables
npm ci
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
npm run test:coverage
npm audit --omit=dev --registry=https://registry.npmjs.org
```

### 3.2 报告 Trace 校验

```bash
node report/trace-data/verify.mjs
cd report/trace-data
shasum -a 256 -c SHA256SUMS
```

### 3.3 重新生成报告截图

```bash
node report/capture-screenshots.mjs
cd report/assets
shasum -a 256 -c SHA256SUMS
```

截图脚本会自动构建、启动隔离服务、访问 `report/trace-data` 并检查浏览器错误。不要通过
手工截图替换，除非脚本在目标环境不可运行且已在报告中说明原因。

## 4. 新 Trace 证据的更新顺序

需要更换验收演示数据时，按以下顺序执行：

1. 在 `report/demo-workspace/` 准备可复现场景。
2. 使用 Pi 官方扩展和独立临时 `PI_TRACE_VISUAL_DIR` 采集。
3. 检查 Trace/raw 中无凭据、`auth.json`、绝对用户主目录或业务秘密。
4. 完整替换 `report/trace-data/v1/` 下的证据，不混用两次采集结果。
5. 更新 `report/trace-data/README.md` 的 Trace ID、Session ID、时长、Turn/Call 统计和过程。
6. 更新 `report/trace-data/verify.mjs` 的预期规模和关键关系。
7. 运行 `verify.mjs`，重新生成 `SHA256SUMS`。
8. 更新 `report/acceptance-report.md` 和 `report/trajectory-chart-guide.md`。
9. 运行 `capture-screenshots.mjs`，人工检查 6 张截图。
10. 重新生成 `report/assets/SHA256SUMS`。

当前复杂演示基线：

- Trace ID：`a4705792-0a85-44da-9285-25b111a6a470`
- 总时长：12,855 ms
- 6 Turn、17 Call
- 6 模型调用、11 工具调用
- 11 个 raw 文件
- 16 条并行关系

## 5. 实现入口

### 5.1 后端

| 路径 | 职责 |
|---|---|
| `deliverables/backend/src/extension/` | Pi 生命周期事件采集 |
| `deliverables/backend/src/domain/` | TraceBuilder、汇总、脱敏和不变量 |
| `deliverables/backend/src/persistence/` | 原子写入 |
| `deliverables/backend/src/catalog/` | Session/Trace 历史扫描 |
| `deliverables/backend/src/server/` | Fastify API、raw、示例和 SPA 托管 |
| `deliverables/backend/tests/` | 后端集成与单元测试 |

### 5.2 前端轨迹图

| 路径 | 职责 |
|---|---|
| `frontend/src/features/trace/TraceOverview.vue` | 压缩总览、模型/工具双轨 |
| `frontend/src/features/trace/OverviewCallBar.vue` | 总览调用条与 TTFT 色块 |
| `frontend/src/features/trace/TurnTimeline.vue` | Turn 分组、折叠和分段 |
| `frontend/src/features/trace/TimelineCallRow.vue` | 瀑布调用概要和横向时间条 |
| `frontend/src/features/trace/trace-data.ts` | 时间布局、排序、筛选和汇总 |
| `frontend/src/features/call/CallDetailPanel.vue` | 选中调用详情 |
| `frontend/src/features/call/RawDataViewer.vue` | raw 按需加载 |

压缩总览与瀑布列表分工必须保持：

- 压缩总览：模型/工具分轨、真实先后、并行分层、模型 TTFT 占比。
- 瀑布列表：按 Turn 和时间顺序逐行展示每次调用的概要。
- TTFT 彩色子块只放在压缩总览，不放进瀑布列表。

## 6. 文档同步矩阵

| 变更类型 | 至少同步 |
|---|---|
| 产品范围/验收项 | 产品需求分析、TASK/WP、追溯矩阵、验收报告 |
| API/schema | 03/04 设计、shared、后端测试、README、追溯矩阵 |
| 轨迹布局/交互 | 05 前端设计、09 最终实现、轨迹图说明、报告截图 |
| 性能策略 | 设计、README、覆盖率/交付报告、已知限制 |
| 安全策略 | 08 安全设计、tests、README、交付报告 |
| 演示数据 | trace-data README/verify/checksums、验收报告、轨迹图说明、截图 |

## 7. 安全与质量约束

- 禁止提交 API Key、Token、Cookie、密码、`auth.json` 或私钥。
- 不把真实用户主目录、完整 system prompt 或业务秘密写入示例和截图。
- 前端不得使用 `v-html`；API 文本和 raw 必须按转义文本或受控 JSON 渲染。
- raw 默认收起，只有用户主动操作后才请求。
- 父子关系只能使用显式证据；时间重叠只能说明并行，不能推断父子关系。
- 汇总和 Trace 时间范围始终基于完整 Trace；搜索/筛选只影响局部展示。
- 保持 Node 版本约束与 `.nvmrc` 一致。
- `deliverables/` 下生成 `dist/`、coverage 和 test-results 时，不要提交可重建产物。

## 8. 当前已知限制

- 2000 Call 使用每段最多 400 Call 的分段渲染，尚未实现视口级虚拟化。
- 新 Trace 需要刷新或重新导航，暂无实时推送。
- 无文件上传。
- 规则脱敏无法保证识别所有业务自定义秘密。

## 9. 工作区与提交约定

- 不要覆盖或回滚与本任务无关的现有改动。
- 执行破坏性 Git 操作前必须获得明确授权。
- 只有用户明确要求时才提交、推送、改标签或重写历史。
- 完成文档或代码修改后，至少执行与改动直接相关的格式、链接、脚本或测试检查。
