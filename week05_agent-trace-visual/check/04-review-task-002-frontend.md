# TASK-002 前端设计符合性审查

| 项目 | 内容 |
|---|---|
| 审查日期 | 2026-11-24 |
| 设计依据 | `plans/DES-002-导航总览与时间轴.md`、`plans/WP-003-会话导航与汇总总览.md`、`plans/WP-004-时间轴与并行关系可视化.md`、`design/05-frontend-design.md` |
| 审查范围 | `deliverables/frontend/src` |

## 1. 设计符合项

| 编号 | 检查项 | 结果 | 证据 |
|---|---|---|---|
| DC-01 | 保留 `/`、`/traces/:traceId?`、`/examples/:exampleId?` 路由 | ✅ | `src/router/index.ts` |
| DC-02 | 桌面三栏，`<1200px` 详情抽屉，`<768px` 导航抽屉 | ✅ | `AppShell.vue`、浏览器 1440/390px 验证 |
| DC-03 | Workspace、Session、Trace 导航接入现有 Catalog API | ✅ | `NavigationPanel.vue`、`catalog.ts` |
| DC-04 | 同一 Session 多 Trace 分别展示和选择 | ✅ | `NavigationPanel.vue`、`navigation.spec.ts` |
| DC-05 | API 调用集中在 `src/api/` | ✅ | `api/traces.ts`；组件内无 axios |
| DC-06 | 汇总由当前 Trace 数据计算 | ✅ | `deriveTraceSummary`、`summary.spec.ts` |
| DC-07 | 展示总时长、Turn、调用总数、模型、工具、错误、主要模型 | ✅ | `TraceSummary.vue` |
| DC-08 | 调用总数等于模型调用数与工具调用数之和 | ✅ | 汇总单测 |
| DC-09 | 错误数仅统计 `failed` | ✅ | DEC-006 对应单测 |
| DC-10 | 主要模型按次数、总耗时、最早调用依次排序 | ✅ | DEC-007 对应单测 |
| DC-11 | loading/empty/failed/partial/ready 互斥 | ✅ | `page-state.ts`、单测、浏览器网络拦截验证 |
| DC-12 | 部分数据保留内容并显示警示 | ✅ | `TraceBrowserView.vue` partial banner |
| DC-13 | 压缩总览使用固定桶展示调用密度并可定位 | ✅ | `TraceOverview.vue` |
| DC-14 | 按 Turn 分组瀑布时间轴 | ✅ | `TurnTimeline.vue`、`groupCallsByTurn` |
| DC-15 | 真实模式按 startedAt、durationMs、Trace 总时长定位 | ✅ | `calculateTimelineLayout` |
| DC-16 | 等宽模式只改变视觉宽度，并保持真实时间文本 | ✅ | `mode-switch.spec.ts`、真实浏览器验证 |
| DC-17 | 等宽模式重叠调用共享步骤，不表达前后依赖 | ✅ | `timeline-layout.spec.ts` |
| DC-18 | 父子关系只使用显式 `parentCallId` | ✅ | `TimelineCallRow.vue` |
| DC-19 | 点击调用更新 `selectedCallId`，详情提供基础占位信息 | ✅ | `CallDetailPanel.vue`、浏览器验证 |
| DC-20 | 支持缩放、滚动、选择与定位当前步骤 | ✅ | Toolbar、TurnTimeline、浏览器验证 |
| DC-21 | 切换 Trace 清除旧选择和筛选状态 | ✅ | `traceStore.load/reset`、`syncFromRoute` |
| DC-22 | 50 Turn/500 Call 完整布局，2000 Call 分段策略 | ✅ | `trace-fixtures.ts`、布局测试 |
| DC-23 | 示例入口与页面状态就绪，完整示例留给 TASK-004 | ✅ | 导航入口和示例占位页 |
| DC-24 | 不实现 TASK-003 搜索、折叠、完整详情和 raw | ✅ | 本轮未新增对应交互 |
| DC-25 | 不使用 `v-html`，不伪造汇总或空轨迹 | ✅ | 全量源码扫描、失败/空状态测试 |
| DC-26 | 生产模式 `/traces/*`、`/examples/*` 深链刷新返回 SPA shell | ✅ | Fastify notFound fallback + 集成测试 |
| DC-27 | Catalog 文件级警告进入 Store 并显示非阻断提示 | ✅ | 共享类型、API 提取、CatalogWarningBanner 与测试 |

## 2. 真实数据验证

使用 Pi 1.5.2 验收数据 `/tmp/pi-trace-acceptance.1lAi02`：

- Workspace：1 个本地工作区。
- Session：1 个。
- Trace：`75c5926e-0da9-4b7c-bcb0-a074c33d8105`。
- 汇总：2.62 s、2 Turn、3 Call、2 模型调用、1 工具调用、0 错误、`deepseek-flash`。
- 页面实际渲染 2 个 Turn 和 3 个调用；真实/等宽切换前后时间文本均为 `23:04:28.022 / 1.08 s`。
- 选中模型调用后右侧显示调用 ID、开始时间、持续时间、类型与基础模型信息。
- 1440px 主区域 `clientWidth=scrollWidth=800`，无外层横向溢出。
- 390px 导航抽屉可打开，焦点进入抽屉，Esc 可关闭。
- 直接加载 `/traces/75c5926e-0da9-4b7c-bcb0-a074c33d8105` 返回 200 并正常渲染页面。
- 验收目录加入一个损坏 Trace 后，页面显示“1 个轨迹文件未加载”，其他 Trace 仍正常展示，浏览器无 console/page error。

截图：

- `check/assets/task-002-real-trace-desktop.png`
- `check/assets/task-002-real-trace-mobile.png`
- `check/assets/task-002-deep-link-warning.png`

## 3. 后端/托管修复

生产静态服务已增加 history 回退：

- `GET /traces/:traceId`、`GET /examples/:exampleId` 返回 `index.html`。
- `/api/*` 未匹配路由和未知非 SPA 路径继续返回 JSON 404。
- 增加 Fastify 集成测试覆盖上述分支。

Catalog 文件级警告已进入前端 Store，并在页面顶部以非阻断警告条展示；损坏文件不会静默消失。

## 4. 结论

- TASK-002 前端范围内设计符合项：27/27。
- Blocker/Critical：0。
- 已知跨层风险：已修复。
- 结论：✅ TASK-002 前端功能与设计一致，可验收。
