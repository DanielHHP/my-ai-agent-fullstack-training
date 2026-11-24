# 阶段2/3 设计检查单

- 项目：Pi 轨迹可视化器
- 生成时间：2026-11-24
- 设计来源：`design/01-tech-stack.md` 至 `design/08-security-design.md`
- 架构类型：单体

## 后端

| 编号 | 维度 | 检查项 | 设计依据 | 验证方式 | 结论 |
|---|---|---|---|---|---|
| D-001 | 架构类型 | 明确指定单体架构 | `02-system-architecture.md` §1 | 核对设计 | ✅ |
| D-002 | 模块职责 | M01-M03 边界清晰，扩展不依赖前端 | `_module-split.md` §2-§3 | 核对依赖 | ✅ |
| D-003 | 接口签名 | API 路径、参数、响应、错误码已定义 | `04-api-design.md` §2-§6 | 核对路由和 DTO | ✅ |
| D-004 | 数据模型 | Trace JSON 字段、约束和派生字段已定义 | `03-database-design.md` §3-§6 | 核对 schema | ✅ |
| D-005 | 业务流程 | 采集、取消、重试、部分数据流程已定义 | `02-system-architecture.md` §3-§4 | 核对代码分支 | ✅ |
| D-006 | 约束边界 | 路径限制、raw 上限、分页上限已定义 | `04-api-design.md` §3、§5、§8 | 核对实现 | ✅ |
| D-007 | Pi 兼容 | 1.5.x 支持与 1.5.2 实测基线已记录 | `_technical-decisions.md` TD-005 | 集成测试 | ✅ |
| D-008 | Python 环境 | 首版不用 Python；未来引入时必须 venv | `_technical-decisions.md` TD-019 | 核对脚本 | ✅ |

## 前端

| 编号 | 维度 | 检查项 | 设计依据 | 验证方式 | 结论 |
|---|---|---|---|---|---|
| F-001 | 页面结构 | 三栏布局、响应式与状态已定义 | `05-frontend-design.md` §5、§11 | 核对页面 | ✅ |
| F-002 | 路由 | 首页、Trace、示例、404 路由已定义 | `05-frontend-design.md` §3 | 核对 router | ✅ |
| F-003 | 组件划分 | 导航、汇总、时间轴、详情组件已定义 | `05-frontend-design.md` §6 | 核对目录 | ✅ |
| F-004 | 状态管理 | catalog/trace/view 三个 store 已定义 | `05-frontend-design.md` §4 | 核对 stores | ✅ |
| F-005 | 接口对齐 | API 调用映射与 DTO 已定义 | `04-api-design.md` §9 | 核对 api 层 | ✅ |
| F-006 | 时间语义 | 真实/等宽与折叠状态相互独立 | `05-frontend-design.md` §7-§8 | 组件测试 | ✅ |
| F-007 | 安全渲染 | 禁止 v-html，raw 默认折叠 | `05-frontend-design.md` §10 | 代码检查 | ✅ |

## 移动端

N/A - 首版无移动端应用；窄屏使用响应式抽屉。

## 跨文档一致性

| 检查项 | 结论 |
|---|---|
| 模块名称与架构文档一致 | ✅ |
| API 字段与 Trace schema 一致 | ✅ |
| 页面路由与 API 调用映射一致 | ✅ |
| 技术决策在部署/安全文档中被引用 | ✅ |
| 设计文档无未解决“待确认” | ✅ |

## 交付结论

设计文档完整性通过。代码框架已完成 `npm run typecheck`、`npm run test`、`npm run lint`、`npm run build` 和本地 HTTP 冒烟验证，详见 `check/03-framework.md`。
