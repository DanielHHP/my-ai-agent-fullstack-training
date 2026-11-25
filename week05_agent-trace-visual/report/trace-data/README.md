# 演示 Trace 数据与生成说明

本目录保存手动验收使用的 Pi 1.5.2 Trace 与 raw 证据。数据来自官方 Pi 扩展的真实
采集，不包含 Provider 凭据、`auth.json`、绝对用户目录或环境变量秘密。

## 数据摘要

| 项目 | 值 |
|---|---|
| Trace ID | `75c5926e-0da9-4b7c-bcb0-a074c33d8105` |
| Session ID | `01a20e16-3966-752d-abae-7d7771366373` |
| Pi 版本 | 1.5.2 |
| Schema 版本 | 1 |
| 总运行时长 | 2,618 ms |
| Turn 数量 | 2 |
| Call 数量 | 3 |
| 模型 / 工具 | 2 / 1 |
| 错误数量 | 0 |

演示对话指令：

```text
Use read to inspect deliverables/README.md and summarize it in one sentence. Do not modify files.
```

## 目录结构

```text
report/trace-data/
└── v1/
    ├── sessions/
    │   └── 01a20e16-3966-752d-abae-7d7771366373-acce88fef9ad/
    │       └── 75c5926e-0da9-4b7c-bcb0-a074c33d8105.trace.json
    └── raw/
        └── 75c5926e-0da9-4b7c-bcb0-a074c33d8105-3443d17b6a80/
            └── call_00_ET_wjxgBGHl0X30yOxcXhve4219-63ce3720eb0a.raw.json
```

目录结构与 Pi 扩展的 `PI_TRACE_VISUAL_DIR` 数据根目录一致，可视化服务可直接读取。

## 重新采集 Trace

以下命令会创建新的临时数据根目录，不会覆盖本目录中的验收证据：

```bash
DEMO_TRACE_DIR="$(mktemp -d /tmp/pi-trace-manual.XXXXXX)"
PI_TRACE_VISUAL_DIR="$DEMO_TRACE_DIR" \
PI_TRACE_VISUAL_DEBUG=1 \
pi --extension "$PWD/deliverables/backend/src/extension/index.ts"
```

随后在 Pi 中发起一次对话，例如：

```text
Use read to inspect deliverables/README.md and summarize it in one sentence. Do not modify files.
```

采集完成后检查生成文件：

```bash
find "$DEMO_TRACE_DIR" -type f | sort
```

确认文件中没有凭据、用户主目录或业务秘密后，再复制到报告目录。

## 用报告数据启动可视化

```bash
cd deliverables
npm ci
npm run build
PI_TRACE_VISUAL_DIR="$PWD/../report/trace-data" npm start
```

打开：

```text
http://127.0.0.1:8787/traces/75c5926e-0da9-4b7c-bcb0-a074c33d8105
```

## 自动校验

在仓库根目录执行：

```bash
node report/trace-data/verify.mjs
```

脚本会校验：

- Trace 和 raw 文件可解析。
- 总运行时长、Turn 和 Call 数量满足手动验收要求。
- 每个调用均包含开始时间、持续时间和内容信息。
- Turn 与 Call 的时间顺序有效。
- rawRef 位于当前 Trace 根目录内且对应文件存在。
- 数据不包含高置信度凭据模式或绝对用户目录。

## 文件校验值

| 文件 | SHA-256 |
|---|---|
| Trace | `ba875498a031232cafa203e3c12f48fb675c04304437cc040b3c686306e7bb7b` |
| Raw | `800baf2a3b6a24bb9a4dd2abf78ce0e1aaf5f393df13b48c2060a6c9bf9cf1f7` |

