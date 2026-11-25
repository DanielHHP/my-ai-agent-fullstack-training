# 前端设计

## 1. 设计目标

以一个可扫描的桌面三栏界面回答三类问题：

1. 当前 Trace 的总体规模和主要耗时在哪里？
2. 每个 Turn 中模型与工具调用如何发生、并行和嵌套？
3. 某个调用的状态、时间、输入输出和错误是什么？

首版为本地只读回放，不提供编辑、上传或实时刷新。

## 2. 技术结构

```text
frontend/src/
├── api/
│   ├── client.ts
│   └── traces.ts
├── components/
│   ├── common/
│   └── layout/
├── features/
│   ├── call/
│   │   ├── CallDetailPanel.vue
│   │   ├── CallToolbar.vue
│   │   └── RawDataViewer.vue
│   └── trace/
│       ├── TraceBrowserView.vue
│       ├── TraceSummary.vue
│       ├── TraceOverview.vue
│       ├── TurnTimeline.vue
│       └── TimelineCallRow.vue
├── router/index.ts
├── stores/
│   ├── catalog.ts
│   ├── trace.ts
│   └── view.ts
├── styles/
├── types/
├── App.vue
└── main.ts
```

## 3. 路由

| 路由 | 说明 | 状态 |
|---|---|---|
| `/` | 重定向到最新可用 Trace 或示例 | public |
| `/traces/:traceId?` | Trace 浏览器 | public |
| `/examples/:exampleId?` | 示例入口 | public |
| `/:pathMatch(.*)*` | 404 与返回入口 | public |

首版无认证和权限守卫，但服务端只允许本机访问。路由守卫只负责：

- 设置页面标题。
- Trace 不存在时跳转到页面失败态。
- 保留可分享的 traceId。

## 4. Pinia 状态

### 4.1 `catalogStore`

```ts
interface CatalogState {
  status: 'idle' | 'loading' | 'ready' | 'failed';
  workspaces: WorkspaceDto[];
  sessions: SessionListItemDto[];
  tracesBySession: Record<string, TraceListItemDto[]>;
  selectedSessionId: string | null;
  error: ApiErrorDto | null;
}
```

### 4.2 `traceStore`

```ts
interface TraceState {
  status: 'idle' | 'loading' | 'ready' | 'partial' | 'failed' | 'empty';
  trace: TraceViewDto | null;
  selectedCallId: string | null;
  rawCallId: string | null;
  error: ApiErrorDto | null;
}
```

### 4.3 `viewStore`

```ts
type TimeMode = 'duration' | 'equal-step';
type FoldMode = 'turn' | 'tool-call';

interface ViewState {
  timeMode: TimeMode;
  foldMode: FoldMode;
  foldedTurnIds: Set<string>;
  foldedToolGroups: Map<string, string[]>;
  filters: { types: CallType[]; statuses: CallStatus[] };
  query: string;
  isPartialResult: boolean;
  zeroResult: boolean;
}
```

`timeMode`、`foldMode`、筛选和搜索互相独立。所有派生视图通过 selectors 计算，不改写 Trace 汇总。

## 5. 页面结构

### 5.1 桌面三栏

```text
┌──────────────────────────────────────────────────────────────────┐
│ 产品标识 | 本地数据状态 | 示例入口                               │
├───────────────┬────────────────────────────────┬─────────────────┤
│ 工作区        │ Trace 汇总                     │ 调用详情        │
│ Session 列表  │ 压缩总览（模型/工具双轨）      │ 概览            │
│ Trace 列表    │ 工具栏                         │ 时间与 Token    │
│               │ Turn 瀑布调用列表              │ 关系/输入输出   │
│               │                                │ 原始内容（折叠）│
└───────────────┴────────────────────────────────┴─────────────────┘
```

### 5.2 响应式

- `>= 1200px`：固定三栏，中央区域弹性。
- `768px-1199px`：详情变为右侧抽屉，时间轴仍多列。
- `< 768px`：左导航和详情均为抽屉；汇总与时间轴单列。

## 6. 组件职责

| 组件 | 输入 | 输出 | 职责 |
|---|---|---|---|
| `AppShell` | route | — | 三栏布局、抽屉 |
| `NavigationPanel` | catalog | select trace | Session/Trace/示例选择 |
| `TraceSummary` | summary | — | 七项 Trace 指标与部分数据标记 |
| `TraceToolbar` | view store | mode/filter/query/fold actions | 时长、Turn/Tool Call、搜索 |
| `TraceOverview` | calls、selectedCallId | select call | 模型/工具水平双轨、TTFT 占比与时间范围 |
| `TurnTimeline` | turns、calls、fold state | select call | Turn 分组与虚拟化 |
| `TimelineCallRow` | call | select/expand | 调用状态、名称、摘要、时间条 |
| `CallDetailPanel` | selected call | close/expand raw | 详情和状态 |
| `RawDataViewer` | raw endpoint | — | 用户主动加载脱敏原文 |
| `StatePanel` | state/error | retry/demo | 加载、空、失败、partial 状态 |

## 7. 时间轴设计

### 7.1 真实比例

- 行位置 = `(call.startedAt - trace.startedAt) / trace.totalDuration`。
- 条宽 = `call.durationMs / trace.totalDuration`。
- 同一条时间轴中的重叠区间自然表达并行。
- 压缩总览固定拆为“模型调用”“工具调用”两条水平主轨。
- 同一主轨内的重叠调用自动分配子行，避免互相遮挡；不同主轨之间不合并。
- 模型调用条内部用深色子块表示 `ttftMs / generationMs`。
- 总览下方的明细区使用按 Turn 分组的瀑布列表行；每行显示调用概要、开始时间和真实持续时间条。

### 7.2 等宽步骤

- 每一步分配相同视觉宽度。
- 保留原始 `startedAt` 和 `durationMs` 文本。
- 使用连接线、Turn 分组或并行标记表达真实关系。
- 不允许用视觉顺序覆盖真实事件顺序。
- 压缩总览中的完整调用条采用等宽视觉宽度，但模型条内部 TTFT 子块仍按真实生成耗时占比绘制。

### 7.3 压缩总览

- 使用独立的模型调用与工具调用水平轨道铺开全部可见调用。
- 模型轨道中的调用条内部显示 TTFT 子块，工具轨道不显示 TTFT。
- 点击任一总览调用会同步选中该调用并打开详情。
- 筛选后的局部调用集合同步到总览，但 Trace 时间范围和汇总仍基于完整数据。

### 7.4 大规模数据

- 50 Turn/500 Call：默认完整渲染并保留在首屏内。
- 2000 Call：按段导航，每段最多渲染 400 Call；末项可达且汇总保持全量。
- 搜索使用纯函数与 150ms 防抖；结果高亮但不改变全量汇总。

## 8. 折叠与选择

### 8.1 Turn 模式

- 每个 Turn 可折叠/展开。
- 折叠后只显示 Turn 标题和状态；汇总值不变。

### 8.2 Tool Call 模式

- 模型调用行始终显示。
- 同 Turn 工具调用折叠为“N 个工具调用”汇总行。
- 汇总行保存折叠前的 `Set<callId>` 和展开状态。
- 点击汇总行恢复折叠前状态，而不是强制全部展开。

### 8.3 选中状态

- `selectedCallId` 独立于折叠状态。
- 选中调用所在 Turn 被折叠时，详情面板保留选中，并在 Turn 标题提示“已选中调用在折叠内容中”。
- 如果用户选择清空，则右侧显示选择提示。

## 9. 搜索与筛选

搜索范围：

- 模型名、Provider。
- 工具名。
- 路径。
- 命令。
- 输入/输出/错误摘要。

筛选类型：

- 全部、模型、工具、失败、取消、未知。

展示规则：

- 顶部显示“局部结果 N / 全部 M”。
- 零结果显示“未找到匹配调用”和清空按钮。
- 筛选后的列表、时间轴和总览共享可见调用集合。
- 汇总指标始终使用完整 Trace。

## 10. 详情与原始数据

- 模型详情显示 TTFT、生成整体耗时、首片段类型、Token、停止原因。
- 工具详情显示参数、结果、错误摘要和父子关系。
- 原始数据默认折叠；用户点击后才请求 `/raw`。
- 超长内容显示截断状态；敏感字段显示已脱敏标记。
- 不使用 `v-html` 渲染任何 API 内容。

## 11. 页面状态

| 状态 | 展示 |
|---|---|
| loading | 骨架屏；不影响已有导航 |
| empty | 说明未发现 Trace，提供示例入口 |
| failed | 错误码、可读信息、重试 |
| partial | 保留已有内容，显示缺失原因与警示 |
| ready | 完整页面 |
| zero-result | 保留汇总和时间范围，提示清空筛选 |

Catalog 返回的文件级 `catalogWarnings` 必须作为非阻断警告展示。用户应知道有文件损坏或版本不支持，同时仍能浏览成功加载的其他 Trace。

## 12. 可访问性

- 折叠按钮使用 `aria-expanded`。
- 调用行可使用键盘 Enter/Space 选择。
- 状态同时显示图标和文字，不用颜色单独传达。
- 抽屉打开后焦点进入并锁定；关闭时返回触发元素。
- 时间轴提供可读的文本摘要和当前步骤定位按钮。

## 13. 测试边界

- 纯函数：汇总、筛选、时间布局、折叠快照、搜索匹配。
- 组件：模式切换、详情同步、折叠恢复、局部结果提示、错误态。
- E2E：打开示例、选择调用、切换时间模式、搜索、折叠、展开原始数据。
- 不应依赖真实模型或网络；fixture 必须脱敏。
