# 需求追溯矩阵

- 更新日期：2026-11-25
- 需求来源：`requirements/original-requirements.md`
- 推导验收来源：`docs/product-requirements-analysis.md`
- 最终实现：`design/09-final-implementation.md`

## 1. 需求到实现

| 需求ID | 需求名称 | 原始来源 | WP | TASK | 实现证据 | 结论 |
|---|---|---|---|---|---|---|
| REQ-001 | Pi 轨迹采集与持久化 | FR-001、FR-003、FR-003A | WP-001 | TASK-001 | `backend/src/extension/index.ts`、`trace-builder.ts`、`trace-writer.ts`、真实 Pi 1.5.2 验收记录 | ✅ |
| REQ-002 | Trace 数据契约与历史导入 | FR-008、NFR 10.3 | WP-002、WP-007 | TASK-001、TASK-004 | `shared/src/index.ts`、`trace-catalog.ts`、`default-example.test.ts`、`trace-catalog.test.ts` | ✅ |
| REQ-003 | Session/Trace 导航 | 页面要求、FR-009 | WP-003 | TASK-002 | `NavigationPanel.vue`、`navigation.spec.ts`、E2E | ✅ |
| REQ-004 | 对话汇总 | FR-002 | WP-003 | TASK-002 | `summary.ts`、`trace-data.ts`、`summary.spec.ts`、`summary-overview.spec.ts` | ✅ |
| REQ-005 | 时间轴与时间关系 | FR-004、FR-004A | WP-004 | TASK-002 | `TurnTimeline.vue`、`timeline-layout.spec.ts`、E2E 真实/等宽 | ✅ |
| REQ-006 | 调用详情 | FR-003、FR-003A、FR-006 | WP-005 | TASK-003 | `CallDetailPanel.vue`、`call-detail-task003.spec.ts`、E2E | ✅ |
| REQ-007 | 状态与数据质量 | FR-005 | WP-002、WP-003、WP-005 | TASK-001 至 TASK-004 | 状态 schema、`StatusLabel`、Catalog warnings、示例 scenario、组件测试 | ✅ |
| REQ-008 | 筛选与搜索 | FR-007 | WP-006 | TASK-003 | `call-view.ts`、`CallToolbar.vue`、`call-view.spec.ts`、E2E | ✅ |
| REQ-009 | 明细折叠 | FR-007A | WP-006 | TASK-003 | `view.ts`、`TurnTimeline.vue`、`fold-store.spec.ts`、E2E | ✅ |
| REQ-010 | 页面状态与示例 | FR-009、示例场景 | WP-003、WP-007 | TASK-002、TASK-004 | `page-state.ts`、`example-store.spec.ts`、`task-004.spec.ts` | ✅ |
| REQ-011 | 安全与隐私 | 安全要求 | WP-001、WP-002、WP-005、WP-008 | TASK-001、TASK-003、TASK-004 | 双层脱敏、Host/raw 限制测试、最终敏感扫描 | ✅ |
| REQ-012 | 工程质量与交付 | 工程质量、交付物 | WP-007、WP-008 | TASK-004 | 全量门禁、`check/06-coverage.md`、`check/07-delivery.md` | ✅ |

## 2. 原始验收项 AC-001 至 AC-018

| 验收ID | 验收项 | 验证方式 | 证据文件或测试名称 | 结论 |
|---|---|---|---|---|
| AC-001 | 总运行时长与起止时间一致 | 独立统计断言 + 页面 | `default-example.test.ts` 的 `derives every summary field...`；E2E 默认示例 | ✅ |
| AC-002 | Turn 数量一致 | schema/统计/页面 | 同 AC-001；`summary.spec.ts`；E2E 断言 2 Turn | ✅ |
| AC-003 | 每次调用显示开始时间 | 组件 + E2E | `TimelineCallRow.vue`；`mode-switch.spec.ts`；详情 E2E | ✅ |
| AC-004 | 每次调用显示持续时长 | 组件 + E2E | `TimelineCallRow.vue`；`mode-switch.spec.ts`；详情 E2E | ✅ |
| AC-005 | 每次调用有内容摘要 | 示例完整性 + 详情测试 | `default-example.test.ts`；`call-detail-task003.spec.ts` | ✅ |
| AC-006 | 真实/等宽时间语义正确 | 布局纯函数 + 浏览器 | `timeline-layout.spec.ts` 两组模式用例；`task-004.spec.ts` 时间文本不变 | ✅ |
| AC-007 | Turn 归属和父子关系可识别 | 数据不变量 + 组件 + E2E | `default-example.test.ts`；`call-detail-task003.spec.ts`；Timeline 子调用提示 | ✅ |
| AC-008 | 成功/失败/取消/未知可区分 | 状态映射 + 示例 scenario | `statusLabel` 测试；默认示例成功/失败/取消；现有 unknown fixture | ✅ |
| AC-009 | 示例统计和时间关系自动化验证 | 单元 + 浏览器 | `default-example.test.ts`、`timeline-layout.spec.ts`、`task-004.spec.ts` | ✅ |
| AC-010 | 至少一份 Pi 历史会话可打开 | 真实 Pi 1.5.2 历史 Trace + API/页面 | `check/07-delivery.md` 的真实 Trace 验收记录；TASK-002/003 历史证据 | ✅ |
| AC-011 | README 可启动并打开示例 | 干净 `npm ci` + README 命令 + 浏览器 | README；`check/07-delivery.md` 干净安装记录；E2E 默认示例 | ✅ |
| AC-012 | 仓库/页面/示例/截图无敏感凭据 | 文本、fixture、构建、PNG 检查 | `check/07-delivery.md` 安全扫描记录 | ✅ |
| AC-013 | 类型/测试/构建通过 | 全量门禁 | `check/06-coverage.md`、`check/07-delivery.md` | ✅ |
| AC-014 | README/示例/截图/设计齐全 | 交付清单 | `deliverables/README.md`、`design/09-final-implementation.md`、`check/assets/task-004-*.png` | ✅ |
| AC-015 | 时长模式切换且不丢真实时间 | 组件 + E2E | `mode-switch.spec.ts`；`task-004.spec.ts` 原始 timing 文本前后一致 | ✅ |
| AC-016 | Turn/Tool Call 折叠规则正确 | 组件 + store + E2E | `fold-store.spec.ts`、`fold-timeline-task003.spec.ts`、`task-004.spec.ts` | ✅ |
| AC-017 | 只导入扩展启用后的 Pi 会话 | 数据范围/文档/扫描测试 | `requirements` 范围、Catalog 只扫描已知目录、`trace-catalog.test.ts` | ✅ |
| AC-018 | TTFT 与生成整体耗时可区分 | 数据 + 组件 + E2E | `call-detail-task003.spec.ts`；默认示例 TTFT 680ms / 生成 3.00s；E2E | ✅ |

## 3. 推导验收项 AC-D01 至 AC-D12

| 验收ID | 验收项 | 验证方式 | 证据文件或测试名称 | 结论 |
|---|---|---|---|---|
| AC-D01 | 同一 Session 多条 Trace 分开统计/展示 | Catalog 集成 | `trace-catalog.test.ts` 的 `groups traces by session...` | ✅ |
| AC-D02 | 采集扩展异常不阻断 Pi 对话 | 异常隔离代码 + 扩展集成 | `extension/index.ts` 的 `safely`/`flush` catch；`extension.test.ts` | ✅ |
| AC-D03 | TTFT 不可靠显示未知 | schema + 组件 | `trace-builder.test.ts` unknown TTFT；`call-detail-task003.spec.ts` | ✅ |
| AC-D04 | 并行区间重叠且等宽仍表达并行 | 布局 + E2E | `timeline-layout.spec.ts`；Timeline 并行徽标；E2E 模式切换 | ✅ |
| AC-D05 | 局部结果标记且全量汇总不变 | 纯函数 + 组件 + E2E | `call-toolbar.spec.ts`、`task-003-combination.spec.ts`、搜索 E2E | ✅ |
| AC-D06 | 折叠父级不丢失选中含义 | 详情/折叠测试 | `call-detail-task003.spec.ts`、`fold-timeline-task003.spec.ts` | ✅ |
| AC-D07 | 损坏文件只影响自身 | Catalog 隔离测试 | `trace-catalog.test.ts` 的 `isolates invalid and unsupported files` | ✅ |
| AC-D08 | raw 默认折叠且敏感字段不直接显示 | 组件 + API + E2E | raw 双层次测试、`task-003.spec.ts`、`task-004.spec.ts` | ✅ |
| AC-D09 | 只通过回环提供并拒绝任意路径 | Host/raw 安全测试 | `app.test.ts` 的 non-local、越界、跨 Trace、符号链接用例 | ✅ |
| AC-D10 | 示例无需 Provider/网络/真实 Pi | 后端隔离 + 浏览器网络断言 | `default-example.test.ts`；`task-004.spec.ts` 只请求示例 API | ✅ |
| AC-D11 | schema 和 Pi 版本可查看/追溯 | Meta + Trace meta + 文档 | `/api/v1/meta` 测试、`TraceView.meta.piVersion`、README、最终设计说明 | ✅ |
| AC-D12 | 压缩总览使用模型/工具独立水平轨道；TTFT 子块按真实占比，等宽模式不改变占比；下方保持瀑布列表行 | 布局测试 + 组件测试 + E2E | `timeline-layout.spec.ts`、`summary-overview.spec.ts`、`timeline.spec.ts`、`task-004.spec.ts` | ✅ |

## 4. 覆盖汇总

- 原始 AC：18/18 有结论，18 通过。
- 推导 AC：12/12 有结论，12 通过。
- 产品需求：12/12 已实现。
- 自动化测试：后端 43、前端 82、Playwright 13。
- 覆盖率：后端行 87.42% / 分支 78.55%；前端行 86.01% / 分支 74.75%。
- Blocker/Critical：0。

## 5. 非验收级遗留限制

- 2000 Call 未实现视口级虚拟化，当前达到每段 400 Call 的分段可用性（Major）。
- 无实时刷新、无文件上传（Major/Minor，按产品决策不进入首版）。
- 默认示例不携带 raw 正文，只验证 raw 不可用状态（Minor）。
