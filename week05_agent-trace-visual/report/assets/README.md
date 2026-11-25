# 验收截图目录

截图由 [`capture-screenshots.mjs`](../capture-screenshots.mjs) 直接生成。推荐使用
`1440 × 900` 视口，保持页面文字和轨迹条清晰。

文件校验值见 [`SHA256SUMS`](SHA256SUMS)，可在本目录执行
`shasum -a 256 -c SHA256SUMS` 复核。

| 文件名 | 页面状态 | 必须体现 |
|---|---|---|
| `01-startup-summary.png` | Trace 启动首页 | 6 Turn、12.9 s、17 Call、6 模型、11 工具、0 错误 |
| `02-overview-order.png` | 压缩总览 | 模型/工具双轨、并行重叠、TTFT 色块和真实先后关系 |
| `03-model-detail.png` | 第一次模型调用详情 | `model-1-1`、开始时间、1.16 s、TTFT、输入输出摘要 |
| `04-tool-detail.png` | `ls` 工具详情 | 开始时间、15 ms、参数和目录结果 |
| `05-raw-data.png` | Raw 展开状态 | 主动加载后的脱敏原始数据 |
| `06-equal-width.png` | 等宽步骤模式 | 原始时间文本不变、TTFT 占比不变 |

生成后检查：

- 图片中不得出现 API Key、Token、密码、`auth.json` 或真实用户主目录。
- 图片文字可以辨认，相关区域没有被其他弹层遮挡。
- 文件名与验收报告中的图片链接一致。
