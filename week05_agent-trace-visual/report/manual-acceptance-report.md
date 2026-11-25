# Pi 轨迹可视化器手动验收报告

- 报告版本：v1.0
- 报告日期：2026-11-25
- 验收对象：Pi 轨迹可视化器 `0.1.0`
- 交付目录：`deliverables/`
- 演示数据：`report/trace-data/`
- 截图目录：`report/assets/`
- 当前状态：⏳ 等待人工操作、补充截图并签署结论

## 1. 验收目标

本次手动验收需要确认以下四项要求：

| 编号 | 验收要求 | 证据位置 | 人工结论 |
|---|---|---|---|
| MAN-01 | 包含一次对话的总运行时长和轮次 | 页面汇总、5.1 节、Trace 数据 | ☐ 通过 ☐ 不通过 |
| MAN-02 | 包含每次调用的开始时间、持续时长和内容信息 | 瀑布列表、详情面板、5.2 节 | ☐ 通过 ☐ 不通过 |
| MAN-03 | 轨迹图正确反映调用之间的时间先后关系 | 压缩总览、瀑布时间条、5.3 节 | ☐ 通过 ☐ 不通过 |
| MAN-04 | 提供可运行说明，并附示例数据或演示截图/录屏 | 本文第 3、4 节，Trace 数据和截图 | ☐ 通过 ☐ 不通过 |

## 2. 验收环境

| 项目 | 验收值 |
|---|---|
| 操作系统 | ____________________ |
| Node.js | ____________________ |
| npm | ____________________ |
| 浏览器及版本 | ____________________ |
| 服务地址 | `http://127.0.0.1:8787` |
| 数据根目录 | `report/trace-data` |
| Trace ID | `75c5926e-0da9-4b7c-bcb0-a074c33d8105` |
| Pi 版本 | 1.5.2 |
| 采集来源 | `pi-extension` |

## 3. 项目运行步骤

以下命令均在仓库根目录执行。仓库根目录指包含 `deliverables/`、`report/` 的目录。

### 3.1 安装依赖并构建

```bash
cd deliverables
npm ci
npm run build
```

预期结果：

- `npm ci` 正常完成，没有安装失败。
- `npm run build` 返回退出码 0。

### 3.2 使用报告内置 Trace 启动

在 `deliverables/` 目录执行：

```bash
PI_TRACE_VISUAL_DIR="$PWD/../report/trace-data" npm start
```

预期结果：

- 服务监听 `127.0.0.1:8787`。
- 健康检查返回 `{"status":"ok"}`。

可选检查：

```bash
curl http://127.0.0.1:8787/healthz
```

### 3.3 打开演示 Trace

浏览器打开：

```text
http://127.0.0.1:8787/traces/75c5926e-0da9-4b7c-bcb0-a074c33d8105
```

预期结果：

- 页面显示“2 个 Turn 的轨迹回放”。
- 汇总区显示总运行时长 `2.62 s`、`2 Turn`、`3 Call`、`2` 次模型调用、
  `1` 次工具调用、`0` 错误。
- 压缩总览分别显示模型调用和工具调用水平轨道。
- 下方显示按 Turn 分组的瀑布调用列表。

### 3.4 校验 Trace 文件

在仓库根目录执行：

```bash
node report/trace-data/verify.mjs
```

预期输出包含：

```text
Trace verification passed
totalDurationMs: 2618
turnCount: 2
callCount: 3
```

详细生成说明见 [`trace-data/README.md`](trace-data/README.md)。

## 4. 手动操作与截图位置

将下列图片按文件名放入 `report/assets/`。文件名不要修改，报告中的占位会自动对应。

### 4.1 启动首页与汇总

操作步骤：

1. 打开第 3.3 节的 Trace 地址。
2. 等待页面加载完成。
3. 确认页面没有加载失败或错误提示。
4. 截图保存为 `report/assets/01-startup-summary.png`。

检查点：

- [ ] 页面标题显示 2 个 Turn。
- [ ] 汇总显示 `2.62 s`。
- [ ] 汇总显示 2 Turn、3 Call、2 模型、1 工具、0 错误。
- [ ] 页面显示 complete/完整数据状态。

截图占位：

![启动首页与汇总](assets/01-startup-summary.png)

### 4.2 压缩总览与时间先后关系

操作步骤：

1. 找到“压缩总览”。
2. 确认模型和工具各占一行。
3. 对照本文 5.3 节检查调用先后。
4. 截图保存为 `report/assets/02-overview-order.png`。

检查点：

- [ ] Turn 1 的模型调用条先出现。
- [ ] Turn 1 的工具调用条位于模型调用开始之后。
- [ ] Turn 2 的模型调用条位于 Turn 1 调用之后。
- [ ] 模型条内部可看到首 Token 延迟占比色块。
- [ ] 工具条内没有 TTFT 色块。

截图占位：

![压缩总览与时间顺序](assets/02-overview-order.png)

### 4.3 模型调用详情

操作步骤：

1. 在压缩总览或瀑布列表中选择 `deepseek-flash` 的第一次模型调用。
2. 在右侧详情面板检查开始时间、持续时间、TTFT、生成耗时和内容摘要。
3. 截图保存为 `report/assets/03-model-detail.png`。

检查点：

- [ ] 调用 ID 为 `model-1-1`。
- [ ] 开始时间为 `23:04:28.022`（Asia/Shanghai）。
- [ ] 持续时间为 `1.08 s`。
- [ ] TTFT 为 `907 ms`，生成整体耗时为 `1.08 s`。
- [ ] 输入和输出摘要可见。
- [ ] 未发现显式父调用时显示“未知”，不进行推测。

截图占位：

![模型调用详情](assets/03-model-detail.png)

### 4.4 工具调用详情

操作步骤：

1. 在瀑布列表中选择 `read` 工具调用。
2. 在右侧详情面板检查参数、结果和开始时间。
3. 截图保存为 `report/assets/04-tool-detail.png`。

检查点：

- [ ] 调用 ID 为 `call_00_ET_wjxgBGHl0X30yOxcXhve4219`。
- [ ] 开始时间为 `23:04:29.102`（Asia/Shanghai）。
- [ ] 持续时间为 `6 ms`。
- [ ] 参数摘要包含 `deliverables/README.md`。
- [ ] 结果摘要显示读取到的 README 文本。

截图占位：

![工具调用详情](assets/04-tool-detail.png)

### 4.5 Raw 数据按需加载

操作步骤：

1. 保持 `read` 调用处于选中状态。
2. 打开右侧详情中的“原始内容”。
3. 等待 raw 请求完成。
4. 截图保存为 `report/assets/05-raw-data.png`。

检查点：

- [ ] 展开前不请求 raw。
- [ ] 展开后 raw 请求成功。
- [ ] raw 内容以转义文本或受控 JSON 展示。
- [ ] 页面中不存在可执行脚本注入。

截图占位：

![Raw 数据](assets/05-raw-data.png)

### 4.6 等宽步骤模式

操作步骤：

1. 点击“等宽步骤”。
2. 对比切换前后的时间和调用顺序。
3. 截图保存为 `report/assets/06-equal-width.png`。

检查点：

- [ ] 调用顺序不改变。
- [ ] 所有原始开始时间文本不改变。
- [ ] 所有原始持续时间文本不改变。
- [ ] 压缩总览中的调用条变为等宽宽度。
- [ ] 模型条内部 TTFT 子块仍保持真实生成耗时占比。

截图占位：

![等宽步骤模式](assets/06-equal-width.png)

## 5. 演示 Trace 客观证据

### 5.1 会话总览

| 指标 | 值 |
|---|---:|
| Trace 总运行时长 | 2,618 ms（2.62 s） |
| Turn 数量 | 2 |
| Call 数量 | 3 |
| 模型调用 | 2 |
| 工具调用 | 1 |
| 错误数量 | 0 |
| Trace 时间范围（Asia/Shanghai） | 23:04:27.980 – 23:04:30.597 |

对话内容摘要：

1. 用户要求模型使用 `read` 读取 `deliverables/README.md`，并用一句话总结，不得修改文件。
2. 第一次模型调用决定读取文件并触发 `read` 工具。
3. 工具读取完成后，第二次模型调用基于读取结果生成一句话总结。

### 5.2 每次调用的开始时间、持续时长和内容

时间均按 `Asia/Shanghai` 展示。

| 序号 | Turn | 类型 | 名称/ID | 开始时间 | 相对开始 | 持续时长 | 内容信息 |
|---:|---|---|---|---|---:|---:|---|
| 1 | Turn 1 | 模型 | `deepseek-flash` / `model-1-1` | 23:04:28.022 | 42 ms | 1,079 ms | 输入：使用 `read` 检查 README 并总结；输出：`I'll read that file. [tool: read]` |
| 2 | Turn 1 | 工具 | `read` / `call_00_ET_wjxgBGHl0X30yOxcXhve4219` | 23:04:29.102 | 1,122 ms | 6 ms | 参数：读取 `deliverables/README.md`；结果：返回该文件完整文本 |
| 3 | Turn 2 | 模型 | `deepseek-flash` / `model-2-2` | 23:04:29.119 | 1,139 ms | 1,475 ms | 输入：同一总结要求；输出：用一句话概括 Pi 轨迹可视化器的 README |

补充指标：

| 调用 | TTFT | 生成耗时 | Token | 停止原因 |
|---|---:|---:|---:|---|
| `model-1-1` | 907 ms | 1,079 ms | 7,256 | `toolUse` |
| `model-2-2` | 776 ms | 1,475 ms | 7,868 | `stop` |

原始数据位置：

- Trace：[`trace-data/v1/sessions/01a20e16-3966-752d-abae-7d7771366373-acce88fef9ad/75c5926e-0da9-4b7c-bcb0-a074c33d8105.trace.json`](trace-data/v1/sessions/01a20e16-3966-752d-abae-7d7771366373-acce88fef9ad/75c5926e-0da9-4b7c-bcb0-a074c33d8105.trace.json)
- Raw：[`trace-data/v1/raw/75c5926e-0da9-4b7c-bcb0-a074c33d8105-3443d17b6a80/call_00_ET_wjxgBGHl0X30yOxcXhve4219-63ce3720eb0a.raw.json`](trace-data/v1/raw/75c5926e-0da9-4b7c-bcb0-a074c33d8105-3443d17b6a80/call_00_ET_wjxgBGHl0X30yOxcXhve4219-63ce3720eb0a.raw.json)

### 5.3 时间先后关系

实际顺序为：

```text
Trace 开始
  └─ Turn 1（23:04:27.981）
       ├─ 模型 model-1-1（23:04:28.022，持续 1.079 s）
       └─ 工具 read（23:04:29.102，持续 0.006 s）
  └─ Turn 2（23:04:29.116）
       └─ 模型 model-2-2（23:04:29.119，持续 1.475 s）
Trace 结束（23:04:30.597）
```

校验结论：

- 每次调用的 `startedAt` 不早于所属 Turn 的开始时间。
- Turn 1 在 Turn 2 之前开始并结束。
- 工具调用在 Trigger 它的第一轮模型调用开始之后发生。
- 第二轮模型调用在工具调用所属 Turn 结束之后开始。
- 时间条、开始时间和持续时间均来自同一 Trace 原始记录。
- Trace 未提供显式父子关系证据时，页面不得把时间相邻或工具关系推测为确定父子关系。

## 6. 人工验收结果

| 验收项 | 结果 | 备注 |
|---|---|---|
| 总运行时长与轮次正确 | ☐ 通过 ☐ 不通过 | |
| 每次调用时间与内容正确 | ☐ 通过 ☐ 不通过 | |
| 时间先后关系正确 | ☐ 通过 ☐ 不通过 | |
| 可运行说明与演示数据完整 | ☐ 通过 ☐ 不通过 | |
| 截图或录屏完整 | ☐ 通过 ☐ 不通过 | |
| 未发现 Blocker/Critical 问题 | ☐ 是 ☐ 否 | |

最终结论：

- [ ] 通过验收
- [ ] 有条件通过
- [ ] 不通过

验收人：____________________  
验收日期：____________________  
补充说明：

______________________________________________________________________

## 7. 已知限制

- 2000 Call 使用每段最多 400 Call 的分段渲染，尚未实现视口级虚拟化。
- 新 Trace 需要刷新页面或重新导航后才能显示，首版不提供实时刷新。
- 默认内置示例不提供 raw 正文；raw 能力使用本文附带的真实脱敏 Trace 验证。

## 8. 证据清单

- [x] 可运行说明：本文第 3 节、仓库 `deliverables/README.md`
- [x] 演示 Trace：`report/trace-data/v1/`
- [x] Trace 生成与校验说明：`report/trace-data/README.md`
- [x] 自动校验脚本：`report/trace-data/verify.mjs`
- [ ] 启动首页截图：`report/assets/01-startup-summary.png`
- [ ] 时间轴截图：`report/assets/02-overview-order.png`
- [ ] 模型详情截图：`report/assets/03-model-detail.png`
- [ ] 工具详情截图：`report/assets/04-tool-detail.png`
- [ ] Raw 数据截图：`report/assets/05-raw-data.png`
- [ ] 等宽模式截图：`report/assets/06-equal-width.png`

