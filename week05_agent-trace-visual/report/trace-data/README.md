# 演示 Trace 数据与生成说明

本目录保存验收使用的 Pi 1.5.2 Trace 与 raw 证据。数据来自官方 Pi 扩展的真实
采集，不包含 Provider 凭据、`auth.json`、绝对用户目录或环境变量秘密。

## 数据摘要

| 项目 | 值 |
|---|---|
| Trace ID | `a4705792-0a85-44da-9285-25b111a6a470` |
| Session ID | `01a2103a-a9f6-7408-98d4-ba6850baf768` |
| Pi 版本 | 1.5.2 |
| Schema 版本 | 1 |
| 总运行时长 | 12,855 ms |
| Turn 数量 | 6 |
| Call 数量 | 17 |
| 模型 / 工具 | 6 / 11 |
| Raw 文件 | 11 |
| 并行关系 | 16 |
| 错误数量 | 0 |

演示对话指令：

```text
You are generating a Pi Trace acceptance demo. Do not modify any file and do
not use the network. Investigate this workspace thoroughly:
1) inspect README.md, package.json, both files under src, the test file, and the
JSON fixture;
2) enumerate the relevant files;
3) run the full npm test suite;
4) run the failing test file directly;
5) explain the root cause with concrete source references and the expected fix,
but do not edit anything.
Use multiple tool calls so the trace demonstrates a multi-step investigation.
Keep the final answer concise.
```

案例过程：

| Turn | 过程 |
|---:|---|
| 1 | 模型并行执行 `ls` 和 `find`，枚举演示工程 |
| 2 | 模型并行执行 6 个 `read`，读取 README、配置、源码、测试和 fixture |
| 3 | 执行完整 `npm test`，得到 2 通过、1 失败 |
| 4 | 单独执行失败测试文件，复现相同结果 |
| 5 | 使用 `grep` 定位折扣实现和辅助函数 |
| 6 | 模型输出根因分析，未修改任何文件 |

演示工程位于 [`../demo-workspace/`](../demo-workspace/)，包含一个故意设置的折扣计算
错误。模型最终定位到 `src/order-pipeline.js` 把 15% 折扣错误实现成固定减 15。

## 目录结构

```text
report/trace-data/
└── v1/
    ├── sessions/
    │   └── 01a2103a-a9f6-7408-98d4-ba6850baf768-b3df6210bfa8/
    │       └── a4705792-0a85-44da-9285-25b111a6a470.trace.json
    └── raw/
        └── a4705792-0a85-44da-9285-25b111a6a470-c1555201e16a/
            └── *.raw.json
```

目录结构与 Pi 扩展的 `PI_TRACE_VISUAL_DIR` 数据根目录一致，可视化服务可直接读取。

## 重新采集 Trace

以下命令会创建新的临时数据根目录，不会覆盖本目录中的验收证据：

```bash
REPO_ROOT="$PWD"
DEMO_TRACE_DIR="$(mktemp -d /tmp/pi-trace-acceptance.XXXXXX)"
cd "$REPO_ROOT/report/demo-workspace"
PI_TRACE_VISUAL_DIR="$DEMO_TRACE_DIR" \
PI_TRACE_VISUAL_DEBUG=1 \
pi --extension "$REPO_ROOT/deliverables/backend/src/extension/index.ts" \
  --tools read,grep,find,ls,bash \
  --no-session --no-extensions --no-skills --no-prompt-templates \
  --print "Inspect README.md, package.json, src/, test/ and fixtures/. Run the full test suite and the failing test file, then explain the root cause with source references. Do not modify files or use the network."
```

也可以在交互式 Pi 会话中发起一次对话，例如：

```text
Inspect README.md, package.json, src/, test/ and fixtures/. Run the full test
suite and the failing test file, then explain the root cause with source
references. Do not modify files.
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
http://127.0.0.1:8787/traces/a4705792-0a85-44da-9285-25b111a6a470
```

## 自动校验

在仓库根目录执行：

```bash
node report/trace-data/verify.mjs
```

脚本会校验：

- Trace 和 raw 文件可解析。
- 总运行时长、6 Turn、17 Call、6 模型调用和 11 工具调用满足验收要求。
- 每个调用均包含开始时间、持续时间和内容信息。
- Turn 与 Call 的时间顺序有效。
- 11 个 rawRef 均位于当前 Trace 根目录内且对应文件存在。
- 16 条并行关系均由时间重叠证据产生。
- 数据不包含高置信度凭据模式或绝对用户目录。

## 文件校验值

完整文件校验值见 [`SHA256SUMS`](SHA256SUMS)。校验方式：

```bash
cd report/trace-data
shasum -a 256 -c SHA256SUMS
```
