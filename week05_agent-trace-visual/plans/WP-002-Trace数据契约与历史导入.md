# WP-002 Trace 数据契约与历史导入

## 1. 目标

建立实时采集、示例数据和 Pi 历史会话共用的版本化 Trace 数据契约，并提供可隔离错误的导入与转换能力。

## 2. 范围

- 包含：
  - 内部 Trace 数据模型与运行时校验。
  - 从扩展轨迹文件加载。
  - 从启用扩展后的 Pi 历史 session/自定义条目转换。
  - 同一 Session 拆分为多条 Trace。
  - 历史格式识别、版本兼容、部分数据降级。
  - 单文件错误隔离和可读错误摘要。
- 不包含：
  - 扩展启用前的 session 还原。
  - `--no-session` 恢复。
  - 任意本地目录读取。
  - 页面上的时间轴渲染。

## 3. 关键业务规则

- 实时与历史数据必须转换为同一内部结构。
- 缺少可验证的关联时不得推断父子关系。
- 一条 Trace 的数据缺失不导致同一 Session 的其他 Trace 无法打开。
- 损坏文件、未知主版本、旧格式分别返回明确错误。
- 默认只读取扩展声明/生成的 Trace 数据；文件访问范围由架构师限定。
- 分支 Session 处理遵循 DEC-003。

## 4. 接口契约（逻辑接口，路径待架构确认）

| 方法 | 路径 | 说明 | 关键入参/出参 | 错误码 |
|---|---|---|---|---|
| GET | `/api/v1/workspaces` | 列出可用工作区/数据源 | workspaceId、名称、会话数 | `DATA_SOURCE_UNAVAILABLE` |
| GET | `/api/v1/sessions` | 列 Session | sessionId、名称、cwd、traceIds | `SESSION_LIST_FAILED` |
| GET | `/api/v1/traces/:traceId` | 获取标准化 Trace | 汇总、Turn、Call、完整性 | `TRACE_NOT_FOUND`、`TRACE_PARSE_FAILED` |
| POST | `/api/v1/imports` | 导入指定已知 Trace（P1，若确认上传） | importId、结果列表、逐文件错误 | `IMPORT_DENIED`、`UNSUPPORTED_VERSION` |

## 5. 数据模型（逻辑实体）

| 实体 | 关键字段 | 约束/说明 |
|---|---|---|
| DataSource | sourceId、type、rootHint、readOnly | 不允许任意路径读取 |
| SessionView | sessionId、name、cwdSummary、traceIds、source | cwd 可脱敏 |
| TraceView | traceId、sessionId、startedAt、endedAt、status、completeness、summary | 汇总由 Calls/Turns 计算 |
| TurnView | turnId、index、callIds、startedAt、endedAt | 顺序稳定 |
| CallView | callId、type、parentCallId、status、time、summaries、metrics、rawRef | rawRef 默认不直接暴露内容 |
| ImportIssue | issueId、level、code、fileNameSummary、message | 不包含敏感内容 |
| SchemaMeta | schemaVersion、piVersion、source、generatedAt | 必须可追溯 |

## 6. 验收标准（可勾选）

- [ ] 扩展采集和示例数据使用同一内部契约并通过校验。
- [ ] 至少一份 Pi 1.5.2 扩展生成的历史会话可正确打开。
- [ ] 同一 Session 的多个执行链映射为多条 Trace。
- [ ] 遇到一个损坏文件时，其他文件和会话仍可读取。
- [ ] 扩展启用前格式与未知版本有明确提示。
- [ ] 缺失时间、关系或结束时展示未知/部分数据，不编造。
- [ ] 文件访问限定在架构确认的数据源范围内。
- [ ] 数据契约版本和 Pi 版本可追溯。

## 7. 三色权限标签

- ✅ Always：新增转换器、校验器、fixture 和测试。
- ⚠️ Ask First：修改 schema 主版本、数据源根目录、Trace 切分规则、历史兼容策略。
- 🚫 Never：读取 Pi 认证文件、接受任意服务器路径、静默跳过一个损坏文件而不报告。

## 8. 依赖

- 依赖 WP：WP-001。
- 被依赖：WP-003、WP-004、WP-005、WP-007。
- 已确认产品输入：DEC-002、DEC-003、DEC-004、DEC-008。

## 9. 负责角色

后端开发；架构师确认数据源边界、契约版本和存储方式。
