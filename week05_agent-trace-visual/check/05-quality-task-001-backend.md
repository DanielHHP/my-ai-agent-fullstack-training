# TASK-001 后端代码质量审查

| 项目 | 内容 |
|---|---|
| 审查日期 | 2026-11-24 |
| 范围 | `deliverables/shared`、`deliverables/backend` |
| 技术栈 | TypeScript、Fastify、Zod、Vitest |

## 1. 自动检查

| 检查项 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ 通过 |
| ESLint | `npm run lint` | ✅ 0 error / 0 warning |
| 后端测试 | `npm run test --workspace @pi-trace-visual/backend` | ✅ 7 文件、33 用例 |
| 覆盖率 | `npm run test:coverage --workspace @pi-trace-visual/backend` | ✅ 行 86.45%、分支 75.98%、函数 87.70% |
| 生产构建 | `npm run build` | ✅ 通过 |
| Pi 扩展加载 | `pi --extension ./deliverables/backend/src/extension/index.ts --version` | ✅ Pi 1.5.2 可加载 |
| 真实 Pi 采集 | 临时目录执行一次 `read` 对话 | ✅ 生成 1 个 Trace 和 1 个 raw 文件 |
| 真实 Trace API | `/sessions`、`/sessions/:id/traces`、`/traces/:id` | ✅ 200，数据同构且统计一致 |
| HTTP 冒烟 | `/healthz`、`/api/v1/sessions`、404 Trace | ✅ 状态正确 |
| 生产依赖审计 | `npm audit --omit=dev` | ✅ 0 vulnerabilities |

## 2. 代码质量

| 检查项 | 结果 | 说明 |
|---|---|---|
| 使用 `any` | ✅ | 业务代码未引入显式 `any` |
| 输入运行时校验 | ✅ | TraceRecordSchema + 不变量检查 |
| 路径穿越 | ✅ | 根目录约束与相对路径检查 |
| 凭据泄漏 | ✅ | key/string 双层脱敏、raw 实际文件扫描 |
| 异常隔离 | ✅ | 扩展 handler 捕获错误，不向 Pi 主流程抛出 |
| 原子文件更新 | ✅ | temp + fsync + rename |
| 时间格式 | ✅ | 持续时间强制整数毫秒 |
| 测试覆盖关键分支 | ✅ | 状态、TTFT、partial、损坏文件、路径越界、原子失败隔离 |

## 3. 质量门禁

| 门禁 | 阈值 | 实际 | 结论 |
|---|---|---:|---|
| Blocker/Critical | 0 | 0 | ✅ |
| 行覆盖率 | ≥80% | 86.45% | ✅ |
| 分支覆盖率 | ≥70% | 75.98% | ✅ |
| TypeScript | 0 error | 0 | ✅ |
| ESLint | 0 error | 0 | ✅ |

## 4. 遗留项

- raw API 与页面展示属于 TASK-003。
- 当前 Catalog 未实现游标分页，`nextCursor` 固定为 null；会话规模扩大时由后续任务补强。

## 5. 真实运行回归

2026-11-24 首次真实 Pi 运行发现 `turnIndex=0` 与 Trace schema 的正整数约束冲突，导致 Trace 校验失败。修复内容：

- 扩展适配层将 Pi 的 0 起始 `turnIndex` 转为 1 起始存储。
- 集成测试改为使用真实 Pi 的 `turnIndex=0`，并断言输出 Turn index 为 1。
- 最终化失败时清理当前 builder，避免 `session_shutdown` 重复尝试并重复报错。

修复后 TypeScript、ESLint、32 项后端测试和生产构建均通过。

2026-11-24 使用 Pi 1.5.2 重新执行真实采集并通过：

- Trace 状态 `completed`，完整性 `complete`，无 warning。
- 总时长 2618 ms，2 Turn，2 模型调用，1 工具调用，0 失败。
- 两次模型调用的 TTFT 分别为 907 ms、776 ms，首输出类型为 `text`、`thinking`。
- `read` 工具耗时 6 ms，raw 引用有效。
- Trace/raw 文件权限均为 `0600`，raw 未命中常见密钥格式。
- `/sessions`、Session Trace 列表和 Trace 详情 API 均返回 200。
