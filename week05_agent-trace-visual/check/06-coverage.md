# 测试覆盖率报告 (Test Coverage Report)

- 执行时间：2026-11-25
- 当前轮次：第 1 轮（最大 3 轮）
- 构建命令：`npm run typecheck && npm run test && npm run lint && npm run build`
- 覆盖率命令：`npm run test:coverage`
- 报告来源：后端 `deliverables/backend/coverage/`，前端
  `deliverables/frontend/coverage/`

## 质量门禁

| 端 | 指标 | 阈值 | 实际 | 结论 |
|---|---|---:|---:|---|
| 后端 | 行覆盖率 | ≥80% | 87.42% | ✅ 通过 |
| 后端 | 分支覆盖率 | ≥70% | 78.55% | ✅ 通过 |
| 后端 | 函数覆盖率 | ≥80% | 89.36% | ✅ 通过 |
| 后端 | 语句覆盖率 | ≥80% | 87.40% | ✅ 通过 |
| 前端 | 行覆盖率 | ≥80% | 86.01% | ✅ 通过 |
| 前端 | 分支覆盖率 | ≥70% | 74.75% | ✅ 通过 |
| 前端 | 函数覆盖率 | ≥80% | 86.02% | ✅ 通过 |
| 前端 | 语句覆盖率 | ≥80% | 85.97% | ✅ 通过 |
| 移动端 | 行/分支覆盖率 | N/A | N/A | ⏭️ 首版无移动应用 |

## 单元测试执行结果

- 后端用例：43 ｜ 通过 43 ｜ 失败 0 ｜ 跳过 0。
- 前端用例：82 ｜ 通过 82 ｜ 失败 0 ｜ 跳过 0。
- 移动端：N/A。
- 总计：125 项自动化单元/组件测试。

## 专项测试

| 能力 | 证据 | 结论 |
|---|---|---|
| 默认示例 schema/统计/场景 | `backend/tests/default-example.test.ts` | ✅ |
| 示例 API 不访问 Catalog | `serves the bundled example without touching the real catalog` | ✅ |
| 示例 API 统一错误 envelope | `returns the unified JSON error envelope when the example is invalid` | ✅ |
| 示例页面不请求 Catalog/raw | `task-004.spec.ts` 网络请求断言 | ✅ |
| 50 Turn / 500 Call | `timeline-layout.spec.ts`、`task-004.spec.ts` | ✅ |
| 2000 Call 分段与数据完整 | `timeline-layout.spec.ts`、`task-004.spec.ts` | ✅ |
| 搜索/筛选/折叠/详情组合 | `call-view.spec.ts`、`task-003-combination.spec.ts`、E2E | ✅ |
| raw 按需、脱敏和越界拒绝 | `app.test.ts`、组件测试、E2E | ✅ |

## 集成与 E2E 执行结果

- Playwright 用例：13 ｜ 通过 13 ｜ 失败 0 ｜ 跳过 0。
- 自带 webServer：通过。
- 测试数据：仓库内工厂与内置示例 fixture。
- `/tmp` 手工数据依赖：无。
- 真实 Provider/模型调用：无。
- Chrome：环境变量优先，系统 Google Chrome 回退，再回退 Playwright Chromium。

浏览器覆盖：

1. 默认示例直接打开，汇总、时间轴、详情和 raw 不可用状态。
2. 真实/等宽模式保持原始时间文本。
3. 模型 TTFT 与生成整体耗时分开展示。
4. 搜索、Turn 折叠和 Tool Call 折叠。
5. fixture 工具 raw 按需加载与 XSS 文本安全。
6. 深链刷新。
7. 390px 导航与详情抽屉。
8. 50 Turn / 500 Call 加载和交互。
9. 2000 Call 分段渲染、末项可达和 Tool Call 折叠。

## 规模验收记录

| 场景 | 结果 |
|---|---|
| 50 Turn / 500 Call | 500 行完整渲染，可选择，可切换真实/等宽模式；最终两轮运行约 1.41–1.89 s 到达可交互状态 |
| 2000 Call | 5 段，每段最多 400 Call；末段 `call-1999` 可达；汇总保持 2000；最终两轮运行约 1.68–1.80 s 到达首段可交互状态 |
| 视口级虚拟化 | ❌ 未实现；已作为 Major 已知限制记录，不以分段渲染冒充视口虚拟化 |

## 后端覆盖率明细

| 目录/文件 | 行覆盖率 | 分支覆盖率 | 结论 |
|---|---:|---:|---|
| `catalog/` | 89.50% | 84.61% | ✅ |
| `domain/` | 90.37% | 79.50% | ✅ |
| `examples/default-trace.ts` | 88.88% | 50.00% | ✅（示例主路径与错误分支另有 API 测试） |
| `extension/` | 77.34% | 68.51% | 目录内单项低于软阈值；合计覆盖率达标 |
| `persistence/` | 94.44% | 91.66% | ✅ |
| `server/app.ts` | 87.14% | 77.96% | ✅ |

## 前端覆盖率明细

| 目录/文件 | 行覆盖率 | 分支覆盖率 | 结论 |
|---|---:|---:|---|
| `features/trace/` | 93.53% | 77.47% | ✅ |
| `features/call/call-view.ts` | 87.50% | 90.56% | ✅ |
| `stores/` | 82.24% | 52.77% | 目录分支低于 70%，但全项目分支覆盖率达标 |
| `src/api/` | 51.85% | 56.66% | API 错误封装由 E2E/后端集成补充 |

## 未覆盖说明

- Vue 模板渲染主要由组件测试与 Playwright 覆盖，不进入 V8 TypeScript 行覆盖统计。
- 测试工厂与 `__tests__` 从产品覆盖率分母中排除，避免测试辅助代码抬高指标。
- `extension/index.ts` 的 Pi 回调异常分支部分不进入自动化覆盖率；真实 Pi 1.5.2
  采集和扩展测试提供了运行证据。
- 2000 Call 的滚动性能仍受单段 400 DOM 行影响，不等同于视口虚拟化。

## 闭环说明

全项目行覆盖率与分支覆盖率均超过阈值，硬门禁 Blocker/Critical 为 0。软门禁无需
用户放行，阶段 6 结论为“通过”。
