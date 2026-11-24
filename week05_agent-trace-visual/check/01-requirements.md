# 阶段1 需求理解摘要

| 项目 | 内容 |
|---|---|
| 输入文档 | `requirements/original-requirements.md`（源：`docs/original-requirements.md` v0.6） |
| 参考界面 | `.analysis-assets/reference.png` |
| 需求状态 | ✅ 产品决策已确认，需求基线冻结 |
| 产出 | 产品需求分析基线、8 个工作包、4 个开发任务计划、控制规则与追溯矩阵 |

## 1. 核心结论

本产品是一个本地运行的 Pi 对话轨迹浏览器，核心交付由四部分组成：

1. Pi 官方扩展采集并持久化轨迹。
2. 将实时采集和历史会话统一为版本化 Trace 数据契约。
3. 用三栏界面展示 Session/Trace 导航、汇总、时间轴和调用详情。
4. 用脱敏示例和自动化测试证明统计与交互准确。

## 2. 统计口径

- Session ≠ Trace；同一 Session 可包含多条 Trace。
- 一个 Trace 包含多个 Turn。
- 一个 Turn 是一次模型响应及它触发的工具执行。
- Call 包含模型调用和工具调用；调用总数为二者之和。
- Trace 总时长不能使用 Session 首尾时间计算。
- 模型 TTFT 与生成整体耗时是不同指标；TTFT 不可靠时必须显示“未知”。
- 完成后的调用才写入持久化数据；未完成导致的数据缺口标记为部分数据。

## 3. 必须交付

- Pi 轨迹采集与保存，不修改 Pi 核心。
- 启用扩展后的 Pi 历史会话导入。
- Session/Trace 导航、汇总指标。
- 真实比例/等宽步骤时间轴、并行与父子关系。
- 调用列表、状态、错误、详情、原始数据。
- 筛选、搜索、Turn/Tool Call 折叠。
- 加载、空态、解析失败、部分数据和示例入口。
- 脱敏示例、自动化测试、README、设计说明、截图或录屏。

## 4. 环境事实

- 当前环境已安装 Pi `1.5.2`。
- Pi 提供官方扩展生命周期和 `agent_start`、`agent_settled`、`turn_start/end`、`message_update`、`tool_execution_start/end` 等事件。
- Pi 会话为版本化 JSONL；仅依赖原生 session 文件不足以可靠还原模型请求开始、TTFT 和工具开始时间，因此扩展需额外持久化时间与关系数据。

## 5. 已确认决策

首版采用静态回放和自动扫描本地 Trace；只导入当前活动分支；Trace 以 `agent_settled` 为终点；总时长采用包含重试、恢复、压缩和运行中用户等待的墙钟时间；支持 Pi 1.5.x；Token 为 P0。完整记录见 `check/01-product-decisions.md`。
