# TASK-003 前端设计符合性审查

| 项目 | 内容 |
|---|---|
| 审查日期 | 2026-11-25 |
| 设计依据 | `plans/DES-003-调用详情与定位交互.md`、`plans/WP-005-调用详情与安全展示.md`、`plans/WP-006-筛选搜索与折叠交互.md`、`design/04-api-design.md`、`design/05-frontend-design.md`、`design/08-security-design.md` |
| 审查范围 | `deliverables/frontend/src`、TASK-003 scoped raw API、TASK-003 浏览器验收 |

## 1. 设计符合项

| 编号 | 检查项 | 结果 | 证据 |
|---|---|---|---|
| DC-01 | raw API 使用既定路径 `GET /traces/:traceId/calls/:callId/raw` | ✅ | `backend/src/server/app.ts`、`app.test.ts` |
| DC-02 | raw 按 Trace/Call 查找真实记录和 `rawRef` | ✅ | `TraceCatalog.getCallRaw` |
| DC-03 | raw 只读取当前 Trace/Call 对应的 expected rawRef，且必须位于配置根目录 | ✅ | expected rawRef 精确比较、根目录相对路径、`realpath` |
| DC-04 | 拒绝跨 Trace raw 目录、绝对路径、`../`、目录、符号链接逃逸和非法 ID | ✅ | 后端集成测试覆盖全部路径 |
| DC-05 | raw 成功返回 callId、content、truncated、redactedFields | ✅ | raw API 集成测试、真实 Pi raw 响应 |
| DC-06 | raw 缺失、Trace/Call 不存在、schemaVersion 不支持或不匹配返回 JSON 错误 | ✅ | `CALL_NOT_FOUND`、`TRACE_NOT_FOUND`、`RAW_PAYLOAD_UNAVAILABLE`、`RAW_PAYLOAD_DENIED` |
| DC-07 | 调用详情显示类型、名称、开始时间、持续时间、状态、Turn、父调用 | ✅ | `CallDetailPanel.vue` |
| DC-08 | 模型显示 Provider、模型、Token、停止原因、TTFT、生成耗时、首输出类型 | ✅ | 模型指标测试、真实 Pi Trace |
| DC-09 | TTFT 为 null 显示“未知”，不回填 generationMs | ✅ | `call-detail-task003.spec.ts` |
| DC-10 | 工具显示工具名、参数摘要、结果摘要和错误摘要 | ✅ | `CallDetailPanel.vue`、工具详情测试 |
| DC-11 | 显示输入/输出摘要 | ✅ | 详情摘要区、真实页浏览器验收 |
| DC-12 | 父子关系只来自显式 parentCallId/relation 证据，证据标签不相互冒充 | ✅ | relation-only 测试断言不出现 nestedCalls |
| DC-13 | raw 默认收起，展开前不请求 | ✅ | 组件测试、Playwright 真实 Trace 网络断言 |
| DC-14 | raw 提供 loading、failed、truncated、redactedFields 状态 | ✅ | `RawDataViewer.vue`、对应组件测试 |
| DC-15 | raw 只使用文本转义或受控 JSON 渲染，不使用 `v-html` | ✅ | `RawDataViewer.vue`、XSS 文本测试、源码扫描 |
| DC-16 | 前端不拼接原文本地路径 | ✅ | 仅调用封装后的 raw API |
| DC-17 | 支持模型、工具、失败、取消、未知筛选 | ✅ | `CallToolbar.vue`、`call-view.spec.ts` |
| DC-18 | 搜索覆盖 Provider、模型、工具、路径、命令和摘要 | ✅ | `filterCalls` 字段测试 |
| DC-19 | 显示全量结果或局部 N / 全部 M | ✅ | `CallToolbar.vue`、浏览器验收 |
| DC-20 | 零结果提供清空筛选入口 | ✅ | Toolbar 与时间轴零结果测试 |
| DC-21 | 搜索/筛选不改变完整 Trace 汇总 | ✅ | `deriveTraceSummary(trace)` 始终读取完整 Trace；组合测试 |
| DC-22 | Turn 可独立折叠并显示标题、状态和 Call 数量 | ✅ | `fold-timeline-task003.spec.ts` |
| DC-23 | Tool Call 模式保留模型调用，只折叠工具调用 | ✅ | 组件测试、Playwright 多工具 fixture |
| DC-24 | 工具折叠行显示准确数量并保存/恢复展开集合和选中状态 | ✅ | `fold-store.spec.ts`、Playwright 组合测试 |
| DC-25 | 折叠不会一次展开全部 Turn/工具组 | ✅ | 单 Turn/单工具组事件测试 |
| DC-26 | 时间模式、折叠、搜索、筛选和选中状态相互独立 | ✅ | `task-003-combination.spec.ts`、浏览器组合测试 |
| DC-27 | 选中调用被筛选/折叠隐藏时详情保留并提示 | ✅ | `CallDetailPanel` hidden notice、浏览器验证 |
| DC-28 | 切换 Trace 清除旧搜索、折叠和选中 | ✅ | `resetForTrace`、Trace Store load、状态测试 |
| DC-29 | 时间轴与压缩总览共享同一局部调用集合 | ✅ | `visibleCalls` 同时传入 `TraceOverview` 和 `TurnTimeline` |
| DC-30 | 局部视图保持真实 Trace 时间范围，不因折叠丢时间数据 | ✅ | 布局和总览 bounds 使用完整 Trace |
| DC-31 | API 调用集中在 `src/api/`，组件不直接使用 axios | ✅ | 组件仅引用 `getCallRaw` 封装 |
| DC-32 | raw 不预加载、不写入 LocalStorage | ✅ | 默认收起、按需请求、无存储调用 |
| DC-33 | 500 Call 浏览器级滚动、选择和模式切换通过 | ✅ | Playwright `500 Call` 用例 |
| DC-34 | 390px 详情抽屉打开、焦点锁定、Esc 关闭、焦点恢复通过 | ✅ | Playwright `390px detail drawer` |
| DC-35 | 多工具、失败、并行 fixture 覆盖 | ✅ | `createTask003InteractionTrace`、浏览器组合用例 |
| DC-36 | Playwright 自带 webServer，API 全部 fixture 拦截，不依赖 `/tmp` 和手工启动 | ✅ | `playwright.config.ts`、`e2e/task-003.spec.ts` |

## 2. 真实 Pi Trace 验证

验收目录：`/tmp/pi-trace-acceptance.1lAi02`

- Trace：`75c5926e-0da9-4b7c-bcb0-a074c33d8105`
- 页面：2 Turn、3 Call、2 模型调用、1 工具调用，无浏览器异常。
- 真实工具调用：`read`，raw 响应 `200` 且 `cache-control: no-store`。
- raw 在点击展开前请求数为 0，展开后请求数为 1。
- 真实/等宽模式切换不改变原始时间文本。
- Tool Call 模式中模型行保持显示，工具行折叠后详情提示“选中调用位于折叠内容中”。

截图证据：

- `check/assets/task-003-real-trace-desktop.png`
- `check/assets/task-003-real-interaction-desktop.png`
- `check/assets/task-003-mobile-detail-drawer.png`
- `check/assets/task-003-500-call.png`
- `check/assets/task-003-filter-fold-parallel.png`

## 3. 结论

- 设计符合项：36/36。
- Blocker/Critical：0。
- 结论：✅ TASK-003 前端与 scoped raw API 符合已确认设计，可进入用户验收。
