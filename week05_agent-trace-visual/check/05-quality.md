# 代码质量审查报告

- 审查时间：2026-11-25
- 审查对象：`deliverables/` 全量代码
- 审查轮次：第 1 轮

## 总体结论

- 后端违反项：Blocker 0｜Critical 0｜Major 0｜Minor 0
- 前端违反项：Blocker 0｜Critical 0｜Major 0｜Minor 0
- 移动端违反项：N/A
- 质量门禁：✅ 通过

## 自动门禁

| 检查项 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ |
| ESLint | `npm run lint` | ✅ 0 error / 0 warning |
| 单元/组件测试 | `npm run test` | ✅ 后端 43、前端 82 |
| 覆盖率 | `npm run test:coverage` | ✅ 后端行 87.42% / 分支 78.55%；前端行 86.01% / 分支 74.75% |
| 生产构建 | `npm run build` | ✅ |
| 浏览器 E2E | `npm run test:e2e` | ✅ 自包含 webServer |
| 生产依赖审计 | `npm audit --omit=dev --registry=https://registry.npmjs.org` | ✅ 0 vulnerabilities |

## 维度覆盖核对

### 后端

| 维度 | 已审查 | 发现违反 | 复核通过 |
|---|---:|---:|---:|
| 命名与模块职责 | ✅ | 0 | ✅ |
| TypeScript strict / 类型收窄 | ✅ | 0 | ✅ |
| 异常处理与降级 | ✅ | 0 | ✅ |
| 路径/文件安全 | ✅ | 0 | ✅ |
| 日志与敏感信息 | ✅ | 0 | ✅ |
| API 契约与错误 envelope | ✅ | 0 | ✅ |
| MySQL/ORM | ⏭️ N/A | 0 | ✅ |

### 前端

| 维度 | 已审查 | 发现违反 | 复核通过 |
|---|---:|---:|---:|
| 命名规约 | ✅ | 0 | ✅ |
| Vue 组合式组件结构 | ✅ | 0 | ✅ |
| TypeScript 类型 | ✅ | 0 | ✅ |
| Pinia 状态边界 | ✅ | 0 | ✅ |
| API 封装 | ✅ | 0 | ✅ |
| XSS/raw 安全 | ✅ | 0 | ✅ |
| 响应式与可访问性 | ✅ | 0 | ✅ |
| ESLint | ✅ | 0 | ✅ |

### 移动端

N/A - 首版无独立移动应用。

### 运维配置

N/A - 本地 npm 启动为首版部署范围，不要求 Docker/CI/CD/监控配置。

## 违反项明细

无 Blocker、Critical、Major 或 Minor 代码规范违反项。

## 整改闭环记录

| 编号 | 违反等级 | 修正措施 | 修正后复核结论 |
|---|---|---|---|
| Q-R01 | Major | raw 精确绑定 expected rawRef 并校验 schemaVersion | ✅ 通过 |
| Q-R02 | Major | relation evidence 不再自动冒充 nestedCalls | ✅ 通过 |
| Q-R03 | Major | E2E 改为自包含 webServer + API fixture | ✅ 通过 |
| Q-R04 | Minor | Node engines 与 jsdom 要求对齐，`.nvmrc` 固定 24.19.0 | ✅ 通过 |

## 闭环说明

所有硬门禁通过，软门禁由覆盖率报告闭环，可进入最终交付确认。
