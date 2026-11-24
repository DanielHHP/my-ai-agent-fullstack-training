# TASK-003 调用详情与定位交互

## 1. 开发任务目标

交付模型/工具调用详情、安全原始数据展示、筛选搜索，以及 Turn/Tool Call 两种折叠交互。

## 2. 开发任务周期

- 开始日期：2026-12-10
- 结束日期：2026-12-16
- 开发任务编号：003
- 前置条件：TASK-002 时间轴和页面状态可交互

## 3. 工作包排序

| 序号 | 工作包 | 负责角色 | 依赖 | 预估工时 |
|---|---|---|---|---|
| 1 | WP-005-调用详情与安全展示.md | 前端开发 | WP-003、WP-004 | 2天 |
| 2 | WP-006-筛选搜索与折叠交互.md | 前端开发 | WP-003、WP-004、WP-005 | 3天 |

## 4. 风险与阻塞项

| 风险 | 影响 | 应对措施 |
|---|---|---|
| 原始内容泄露敏感信息 | 安全验收失败 | 统一脱敏和截断函数；原始数据默认折叠；加入安全 fixture |
| 搜索改变全量统计引发误读 | 数据口径错误 | 汇总与可见结果分离，始终显示局部/全量范围 |
| 折叠与选中、搜索、时间模式冲突 | 交互状态错乱 | 使用独立状态域和组合组件测试 |
| TTFT 缺失被错误回填 | 模型耗时验收失败 | 数据层保留 unknown，UI 禁止兜底为整体耗时 |

## 5. 交付物清单

- [x] 前端：调用详情、模型/工具专属字段、关系和安全展示
- [x] 前端：筛选、搜索、Turn/ToolCall 折叠
- [x] 单元测试：脱敏、搜索匹配、折叠状态恢复
- [x] 组件测试：详情同步、局部结果提示、折叠与搜索组合
- [x] 安全检查记录

## 6. 验收标准

- [x] WP-005、WP-006 全部验收项完成。
- [x] 模型调用分别显示 TTFT 和生成整体耗时，未知值不伪造。
- [x] 工具参数、结果和错误摘要可见且已脱敏。
- [x] 按模型、工具、错误筛选，按指定字段搜索。
- [x] Tool Call 模式只折叠工具调用，模型行始终显示。
- [x] 折叠后的工具汇总行显示准确数量并可恢复展开。
- [x] 折叠、搜索、时间模式和详情可同时工作。
- [x] 设计符合性和代码质量审查无 Blocker/Critical。

## 7. 实施结果

### 7.1 后端 scoped prerequisite

- 新增 `GET /api/v1/traces/:traceId/calls/:callId/raw`，按 `traceId`、`callId`、`rawRef` 查找真实 Trace 调用。
- 使用 UUID/安全字符白名单，并要求 rawRef 精确匹配当前 Trace/Call 推导出的 expected rawRef。
- 使用根目录相对路径、`realpath`、raw schemaVersion 和文件内 callId 校验。
- 拒绝跨 Trace raw 目录、绝对路径、`../`、目录、符号链接逃逸和非法 ID。
- 服务端二次脱敏并返回 `callId`、`contentType`、`content`、`truncated`、`redactedFields`。
- raw 成功与错误响应均设置 `cache-control: no-store`。
- 集成测试覆盖成功、raw 缺失、Trace/Call 不存在或不匹配、绝对路径、`../`、目录、非法 ID 和符号链接逃逸。

### 7.2 前端交互

- `CallDetailPanel` 展示通用字段、模型指标、工具摘要、输入/输出/错误摘要和有证据的父子关系。
- TTFT 为 `null` 时固定显示“未知”，不使用 `generationMs` 回填。
- `RawDataViewer` 默认收起，展开后请求；提供 loading、failed、truncated、redactedFields 状态，内容只用转义文本/受控 JSON 展示。
- `CallToolbar` 提供全部/模型/工具/失败/取消/未知筛选，以及 Provider、模型、工具、路径、命令和摘要搜索。
- 结果明确显示“全量结果 M”或“局部结果 N / 全部 M”，零结果提供清空入口。
- Turn 可独立折叠；Tool Call 模式保留模型行，将工具折叠为准确数量汇总行，并按快照恢复此前选中的工具。
- 搜索、筛选、时间模式、折叠与 `selectedCallId` 独立；选中调用被筛选或折叠隐藏时，详情保留选中并显式提示。
- 时间轴与压缩总览使用同一局部调用集合，Trace 汇总始终由完整 Trace 派生。

### 7.3 验证结果

- 后端 39 项、前端 77 项测试通过。
- 前端覆盖率：行 84.94%、分支 81.02%；后端覆盖率：行 86.80%、分支 78.17%。
- Playwright 4 项通过：500 Call 滚动/选择/模式切换、多工具失败并行组合、fixture raw 按需加载、390px 详情抽屉焦点锁定与恢复。
- Playwright 自带 webServer，所有 API 使用 fixture 拦截，不依赖手工服务或 `/tmp` 数据。
- rawRef 精确绑定当前 Trace/Call，跨 Trace raw 目录和 raw schemaVersion 非 1 均拒绝。
- relation-only 关系只展示 event-correlation，不冒充 nestedCalls。
- 真实 Pi 1.5.2 Trace 页面无 console/page/request error。
- `typecheck`、`test`、`lint`、`build` 全部通过。
- 本轮未提交 git，等待用户验收。
