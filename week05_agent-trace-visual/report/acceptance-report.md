# Pi 轨迹可视化器验收报告

- 报告版本：v1.1
- 报告日期：2026-11-25
- 验收对象：Pi 轨迹可视化器 `0.1.0`
- 交付目录：`deliverables/`
- 演示数据：`report/trace-data/`
- 截图目录：`report/assets/`
- 自动截图脚本：`report/capture-screenshots.mjs`
- 验收结论：✅ 通过

## 1. 验收目标

| 编号 | 验收要求 | 证据位置 | 结论 |
|---|---|---|---|
| AC-MAN-01 | 包含一次对话的总运行时长和轮次 | 第 5.1 节、启动截图 | ✅ |
| AC-MAN-02 | 包含每次调用的开始时间、持续时长和内容信息 | 第 5.2 节、详情截图 | ✅ |
| AC-MAN-03 | 轨迹图正确反映调用之间的时间先后关系 | 第 5.3 节、总览截图 | ✅ |
| AC-MAN-04 | 提供可运行说明，并附示例数据或演示截图/录屏 | 第 3、4、6 节 | ✅ |

## 2. 验收环境

| 项目 | 验收值 |
|---|---|
| 操作系统 | macOS |
| Node.js | 24.14.1 |
| npm | 当前交付 lockfile |
| 浏览器 | Google Chrome / Playwright Chromium |
| 服务地址 | `http://127.0.0.1:8787` |
| 数据根目录 | `report/trace-data` |
| Trace ID | `a4705792-0a85-44da-9285-25b111a6a470` |
| Session ID | `01a2103a-a9f6-7408-98d4-ba6850baf768` |
| Pi 版本 | 1.5.2 |
| 采集来源 | `pi-extension` |

## 3. 项目运行步骤

以下命令均在仓库根目录执行。

### 3.1 安装依赖并构建

```bash
cd deliverables
npm ci
npm run build
```

预期结果：

- `npm ci` 正常完成。
- `npm run build` 返回退出码 0。

### 3.2 使用报告内置 Trace 启动

在 `deliverables/` 目录执行：

```bash
PI_TRACE_VISUAL_DIR="$PWD/../report/trace-data" npm start
```

预期结果：

- 服务监听 `127.0.0.1:8787`。
- 健康检查返回 `{"status":"ok"}`。

```bash
curl http://127.0.0.1:8787/healthz
```

### 3.3 打开演示 Trace

浏览器打开：

```text
http://127.0.0.1:8787/traces/a4705792-0a85-44da-9285-25b111a6a470
```

预期结果：

- 页面标题为 `6 个 Turn 的轨迹回放`。
- 汇总显示总运行时长 `12.9 s`、`6 Turn`、`17 Call`。
- 汇总显示 `6` 次模型调用、`11` 次工具调用、`0` 错误。
- 压缩总览分别显示模型调用和工具调用水平轨道。
- 下方显示按 Turn 分组的瀑布调用列表。

### 3.4 校验 Trace 文件

```bash
node report/trace-data/verify.mjs
```

预期输出开头：

```text
Trace verification passed
```

### 3.5 重新生成验收截图

```bash
node report/capture-screenshots.mjs
```

脚本会：

1. 构建交付工程。
2. 使用 `report/trace-data` 启动隔离服务。
3. 打开演示 Trace。
4. 校验汇总、详情和 TTFT 比例。
5. 写入 6 张验收截图。
6. 检查浏览器控制台和页面异常均为 0。

## 4. 验收页面与截图

### 4.1 启动首页与汇总

![启动首页与汇总](assets/01-startup-summary.png)

验收点：

- [x] 页面标题显示 6 个 Turn。
- [x] 汇总显示 `12.9 s`。
- [x] 汇总显示 6 Turn、17 Call、6 模型、11 工具。
- [x] 页面显示完整数据状态。

### 4.2 压缩总览与时间先后关系

![压缩总览与时间顺序](assets/02-overview-order.png)

验收点：

- [x] 模型和工具调用位于不同水平轨道。
- [x] Turn 1 的 `ls` 与 `find` 呈现并行重叠。
- [x] Turn 2 的 6 次 `read` 呈现并行重叠。
- [x] 后续测试、grep 和最终模型调用按时间依次出现。
- [x] 模型条内显示 TTFT 色块，工具条内不显示 TTFT。

### 4.3 模型调用详情

![模型调用详情](assets/03-model-detail.png)

验收点：

- [x] 显示调用 ID、开始时间、持续时间和状态。
- [x] 显示模型、Provider、Token、TTFT、生成耗时和停止原因。
- [x] 显示输入和输出摘要。
- [x] 没有显式父级证据时显示“未知”，不推测关系。

### 4.4 工具调用详情

![工具调用详情](assets/04-tool-detail.png)

验收点：

- [x] `ls` 调用 ID 完整显示。
- [x] 开始时间为 `09:03:31.395`（Asia/Shanghai）。
- [x] 持续时间为 `15 ms`。
- [x] 参数摘要显示路径 `.` 和数量限制。
- [x] 结果摘要显示目录中的 README、fixture、src 和 test。

### 4.5 Raw 数据按需加载

![Raw 数据](assets/05-raw-data.png)

验收点：

- [x] raw 仅在展开后请求。
- [x] raw 请求返回成功。
- [x] 内容按转义文本或受控 JSON 展示。
- [x] 页面未执行工具输出中的任何 HTML/脚本。

### 4.6 等宽步骤模式

![等宽步骤模式](assets/06-equal-width.png)

验收点：

- [x] 调用顺序不改变。
- [x] 原始开始时间和持续时间文本不改变。
- [x] 压缩总览中的调用条使用等宽视觉宽度。
- [x] `model-2-2` 的 TTFT 子块仍约为 `637 / 2096 = 30.39%`。

## 5. 演示 Trace 客观证据

### 5.1 会话总览

| 指标 | 值 |
|---|---:|
| Trace 总运行时长 | 12,855 ms（12.9 s） |
| Turn 数量 | 6 |
| Call 数量 | 17 |
| 模型调用 | 6 |
| 工具调用 | 11 |
| Raw 文件 | 11 |
| 并行关系 | 16 |
| 错误数量 | 0 |
| Trace 时间范围（Asia/Shanghai） | 09:03:30.190 – 09:03:43.045 |

### 5.2 每次调用的时间与内容

时间均为 Asia/Shanghai。

| # | Turn | 类型 | 工具/模型 | 开始时间 | 持续时间 | 内容摘要 |
|---:|---:|---|---|---|---:|---|
| 1 | 1 | 模型 | `deepseek-flash` | 09:03:30.231 | 1,163 ms | 规划工作区调查，并行调用 `ls` 与 `find` |
| 2 | 1 | 工具 | `ls` | 09:03:31.395 | 15 ms | 列出 fixture、package、README、src、test |
| 3 | 1 | 工具 | `find` | 09:03:31.398 | 687 ms | 枚举全部 6 个项目文件 |
| 4 | 2 | 模型 | `deepseek-flash` | 09:03:32.095 | 2,096 ms | 决定并行读取核心文件 |
| 5 | 2 | 工具 | `read` | 09:03:34.191 | 9 ms | 读取 `README.md` |
| 6 | 2 | 工具 | `read` | 09:03:34.191 | 9 ms | 读取 `package.json` |
| 7 | 2 | 工具 | `read` | 09:03:34.191 | 9 ms | 读取 `src/order-pipeline.js` |
| 8 | 2 | 工具 | `read` | 09:03:34.191 | 9 ms | 读取 `src/price-rules.js` |
| 9 | 2 | 工具 | `read` | 09:03:34.192 | 10 ms | 读取 `test/order-pipeline.test.js` |
| 10 | 2 | 工具 | `read` | 09:03:34.192 | 9 ms | 读取 `fixtures/orders.json` |
| 11 | 3 | 模型 | `deepseek-flash` | 09:03:34.209 | 1,000 ms | 决定先运行完整测试 |
| 12 | 3 | 工具 | `bash` | 09:03:35.209 | 570 ms | 执行完整 `npm test`，结果 2 通过、1 失败 |
| 13 | 4 | 模型 | `deepseek-flash` | 09:03:35.783 | 1,126 ms | 决定单独重跑失败测试 |
| 14 | 4 | 工具 | `bash` | 09:03:36.909 | 226 ms | 执行失败测试文件并确认相同断言差异 |
| 15 | 5 | 模型 | `deepseek-flash` | 09:03:37.138 | 1,548 ms | 定位固定减 15 与百分比折扣之间的差异 |
| 16 | 5 | 工具 | `grep` | 09:03:38.691 | 653 ms | 搜索折扣实现并取得精确行号 |
| 17 | 6 | 模型 | `deepseek-flash` | 09:03:39.348 | 3,691 ms | 输出根因、金额计算过程和建议修复 |

模型指标：

| 调用 | TTFT | 生成耗时 | Token | 停止原因 |
|---|---:|---:|---:|---|
| `model-1-1` | 939 ms | 1,163 ms | 1,934 | `toolUse` |
| `model-2-2` | 637 ms | 2,096 ms | 2,410 | `toolUse` |
| `model-3-3` | 398 ms | 1,000 ms | 3,512 | `toolUse` |
| `model-4-4` | 810 ms | 1,126 ms | 4,082 | `toolUse` |
| `model-5-5` | 841 ms | 1,548 ms | 4,522 | `toolUse` |
| `model-6-6` | 315 ms | 3,691 ms | 5,511 | `stop` |

模型最终定位的案例问题：

```text
src/order-pipeline.js 将 15% 折扣错误实现为固定减 15。
应使用 percentageDiscount(subtotal, 15)，而不是 subtotal - 15。
```

### 5.3 时间先后关系

```text
Turn 1  09:03:30.191
  ├─ model-1-1        09:03:30.231
  ├─ ls               09:03:31.395
  └─ find             09:03:31.398

Turn 2  09:03:32.093
  ├─ model-2-2        09:03:32.095
  └─ 6 × read         09:03:34.191 / .192

Turn 3  09:03:34.206
  ├─ model-3-3        09:03:34.209
  └─ npm test         09:03:35.209

Turn 4  09:03:35.781
  ├─ model-4-4        09:03:35.783
  └─ failing test     09:03:36.909

Turn 5  09:03:37.136
  ├─ model-5-5        09:03:37.138
  └─ grep             09:03:38.691

Turn 6  09:03:39.346
  └─ model-6-6        09:03:39.348
```

校验结论：

- 6 个 Turn 严格串行，前一轮结束后才开始下一轮。
- 所有调用开始时间位于所属 Turn 的时间范围内。
- `ls` 与 `find` 时间重叠，`find` 持续到 `ls` 结束后，页面可呈现并行。
- 6 个 `read` 调用的开始时间仅相差 1 ms，形成 16 条时间重叠并行关系。
- 工具调用发生在其触发模型调用之后。
- 最终模型调用位于最后，持续到 Trace 结束前约 3 ms。
- 页面不把时间重叠误标为父子关系。

## 6. 示例对话与演示文件

演示工程位于 [`demo-workspace/`](demo-workspace/)，包含订单折扣、税率、fixture 和
测试，故意设置一个折扣计算错误。

用户输入摘要：

```text
检查 README、配置、源码、测试和 fixture；
枚举文件；
运行完整测试和失败测试；
定位根因并给出修复建议；
不得修改文件或使用网络。
```

对话过程：

1. 模型并行枚举工作区。
2. 模型并行读取全部关键文件。
3. 完整测试得到 3 项中 2 通过、1 失败。
4. 单独重跑失败测试，复现相同结果。
5. 使用 grep 定位实现行号。
6. 最终回答解释折扣计算错误及其影响。

Trace 与 raw 文件位于 [`trace-data/`](trace-data/)，校验值见
[`trace-data/SHA256SUMS`](trace-data/SHA256SUMS)。

## 7. 验收结论

| 验收项 | 结果 | 证据 |
|---|---|---|
| 总运行时长与轮次正确 | ✅ 通过 | 12.9 s、6 Turn |
| 每次调用时间与内容正确 | ✅ 通过 | 17 条调用表、详情截图 |
| 时间先后关系正确 | ✅ 通过 | 6 Turn 串行、16 条并行关系 |
| 可运行说明与演示数据完整 | ✅ 通过 | README、Trace、截图脚本 |
| 截图完整 | ✅ 通过 | 6 张自动生成截图 |
| Blocker/Critical 问题 | ✅ 0 | 浏览器错误和 trace 校验通过 |

验收结论：**通过**。

验收人：____________________  
验收日期：____________________  
补充说明：

______________________________________________________________________

## 8. 已知限制

- 2000 Call 使用每段最多 400 Call 的分段渲染，尚未实现视口级虚拟化。
- 新 Trace 需要刷新页面或重新导航后才能显示，首版不提供实时刷新。
- 本报告截图由 Playwright 自动生成；如需留档，可再补充录屏。

## 9. 证据清单

- [x] 运行说明：[`../deliverables/README.md`](../deliverables/README.md)
- [x] Trace 数据：[`trace-data/v1/`](trace-data/v1/)
- [x] Trace 生成说明：[`trace-data/README.md`](trace-data/README.md)
- [x] Trace 自动校验：[`trace-data/verify.mjs`](trace-data/verify.mjs)
- [x] 文件校验值：[`trace-data/SHA256SUMS`](trace-data/SHA256SUMS)
- [x] 演示工程：[`demo-workspace/`](demo-workspace/)
- [x] 截图生成脚本：[`capture-screenshots.mjs`](capture-screenshots.mjs)
- [x] 截图校验值：[`assets/SHA256SUMS`](assets/SHA256SUMS)
- [x] 启动首页：[`assets/01-startup-summary.png`](assets/01-startup-summary.png)
- [x] 时间顺序：[`assets/02-overview-order.png`](assets/02-overview-order.png)
- [x] 模型详情：[`assets/03-model-detail.png`](assets/03-model-detail.png)
- [x] 工具详情：[`assets/04-tool-detail.png`](assets/04-tool-detail.png)
- [x] Raw 数据：[`assets/05-raw-data.png`](assets/05-raw-data.png)
- [x] 等宽模式：[`assets/06-equal-width.png`](assets/06-equal-width.png)
