<template>
  <section class="call-detail">
    <div
      v-if="!call"
      class="call-detail__empty"
    >
      <span class="call-detail__empty-mark">↖</span>
      <h2>选择一个调用</h2>
      <p>点击调用列表或时间轴中的调用，查看时间、模型、工具与原始内容。</p>
    </div>

    <template v-else>
      <header class="call-detail__header">
        <p class="call-detail__eyebrow">
          {{ call.type === 'model' ? '模型调用' : '工具调用' }}
        </p>
        <h2>{{ call.name }}</h2>
        <div class="call-detail__badges">
          <span :class="`status-badge status-badge--${call.status}`">
            {{ statusLabel(call.status) }}
          </span>
          <span class="neutral-badge">{{ turnLabel }}</span>
        </div>
      </header>

      <div
        v-if="hiddenByFilter"
        class="hidden-notice"
        role="status"
      >
        选中调用未包含在当前筛选结果中，详情仍保留原选中含义。
      </div>
      <div
        v-if="hiddenByFold"
        class="hidden-notice hidden-notice--fold"
        role="status"
      >
        选中调用位于折叠内容中。
      </div>

      <section class="detail-section">
        <h3>调用概览</h3>
        <dl class="detail-facts">
          <div>
            <dt>类型</dt>
            <dd>{{ call.type === 'model' ? '模型' : '工具' }}</dd>
          </div>
          <div>
            <dt>名称</dt>
            <dd>{{ call.name }}</dd>
          </div>
          <div>
            <dt>调用 ID</dt>
            <dd>{{ call.id }}</dd>
          </div>
          <div>
            <dt>开始时间</dt>
            <dd>{{ formatTimestamp(call.startedAt) }}</dd>
          </div>
          <div>
            <dt>持续时间</dt>
            <dd>{{ formatDuration(call.durationMs) }}</dd>
          </div>
          <div>
            <dt>状态</dt>
            <dd>{{ statusLabel(call.status) }}</dd>
          </div>
          <div>
            <dt>Turn</dt>
            <dd>{{ turnLabel }}</dd>
          </div>
          <div>
            <dt>父调用</dt>
            <dd>{{ parentLabel }}</dd>
          </div>
        </dl>
      </section>

      <section
        v-if="call.type === 'model'"
        class="detail-section"
      >
        <h3>模型指标</h3>
        <dl class="detail-facts">
          <div>
            <dt>Provider</dt>
            <dd>{{ call.model.provider }}</dd>
          </div>
          <div>
            <dt>模型</dt>
            <dd>{{ call.model.model }}</dd>
          </div>
          <div>
            <dt>Token</dt>
            <dd>{{ tokenSummary }}</dd>
          </div>
          <div>
            <dt>停止原因</dt>
            <dd>{{ call.model.stopReason }}</dd>
          </div>
          <div>
            <dt>TTFT</dt>
            <dd :class="{ 'unknown-value': call.model.ttftMs === null }">
              {{ formatDuration(call.model.ttftMs) }}
            </dd>
          </div>
          <div>
            <dt>生成整体耗时</dt>
            <dd>{{ formatDuration(call.model.generationMs) }}</dd>
          </div>
          <div>
            <dt>首输出片段类型</dt>
            <dd>{{ firstOutputTypeLabel(call.model.firstOutputType) }}</dd>
          </div>
        </dl>
        <p
          v-if="call.model.ttftMs === null"
          class="metric-note"
        >
          TTFT 未被 Provider 或事件流可靠提供，因此显示“未知”，不使用生成整体耗时代替。
        </p>
      </section>

      <section
        v-else
        class="detail-section"
      >
        <h3>工具指标</h3>
        <dl class="detail-facts">
          <div>
            <dt>工具名</dt>
            <dd>{{ call.tool.toolName }}</dd>
          </div>
          <div>
            <dt>参数摘要</dt>
            <dd class="summary-value">
              {{ call.tool.argumentsSummary || '无参数摘要' }}
            </dd>
          </div>
          <div>
            <dt>结果摘要</dt>
            <dd class="summary-value">
              {{ call.tool.resultSummary || '无结果摘要' }}
            </dd>
          </div>
          <div>
            <dt>错误摘要</dt>
            <dd class="summary-value">
              {{ call.tool.errorSummary || '无错误摘要' }}
            </dd>
          </div>
        </dl>
      </section>

      <section class="detail-section">
        <h3>输入 / 输出摘要</h3>
        <div class="summary-card">
          <strong>输入</strong>
          <pre>{{ call.inputSummary || '无输入摘要' }}</pre>
        </div>
        <div class="summary-card">
          <strong>输出</strong>
          <pre>{{ call.outputSummary || '无输出摘要' }}</pre>
        </div>
        <div
          v-if="call.errorSummary"
          class="summary-card summary-card--error"
        >
          <strong>错误</strong>
          <pre>{{ call.errorSummary }}</pre>
        </div>
      </section>

      <section class="detail-section">
        <h3>有证据的父子关系</h3>
        <p class="relation-note">
          仅展示显式 parentCallId 或 Trace relation 证据；并行时间重叠不作为父子关系。
        </p>
        <dl class="detail-facts">
          <div>
            <dt>父级</dt>
            <dd>{{ parentLabel }}</dd>
          </div>
          <div>
            <dt>子级</dt>
            <dd>{{ childLabel }}</dd>
          </div>
          <div>
            <dt>关系证据</dt>
            <dd>{{ evidenceLabel }}</dd>
          </div>
        </dl>
      </section>

      <RawDataViewer
        v-if="trace"
        :trace-id="trace.traceId"
        :call="call"
        :is-example="Boolean(trace.isExample)"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type {
  Call,
  FirstOutputType,
  TraceView
} from '@pi-trace-visual/shared';
import {
  formatDuration,
  formatTimestamp,
  statusLabel
} from '../trace/trace-data';
import RawDataViewer from './RawDataViewer.vue';

const props = withDefaults(
  defineProps<{
    call: Call | null;
    trace: TraceView | null;
    hiddenByFilter?: boolean;
    hiddenByFold?: boolean;
  }>(),
  {
    hiddenByFilter: false,
    hiddenByFold: false
  }
);

const turnLabel = computed(() => {
  if (!props.call) {
    return '未知';
  }
  const turn = props.trace?.turns.find(
    (candidate) => candidate.id === props.call?.turnId
  );
  return turn ? `Turn ${turn.index}` : props.call.turnId;
});

const parentCall = computed(() => {
  const parentId = relationParentId.value;
  if (!parentId) {
    return null;
  }
  return (
    props.trace?.calls.find(
      (candidate) => candidate.id === parentId
    ) ?? null
  );
});

const relationParentId = computed(() => {
  if (!props.call) {
    return null;
  }
  if (props.call.parentCallId) {
    return props.call.parentCallId;
  }
  const relation = props.trace?.relations.find(
    (candidate) =>
      candidate.kind === 'parent-child' &&
      candidate.callIds[1] === props.call?.id
  );
  return relation?.callIds[0] ?? null;
});

const directChildCalls = computed(() => {
  if (!props.call || !props.trace) {
    return [];
  }
  return props.trace.calls.filter(
    (candidate) => candidate.parentCallId === props.call?.id
  );
});

const childCalls = computed(() => {
  if (!props.call || !props.trace) {
    return [];
  }
  const childIds = new Set(directChildCalls.value.map((call) => call.id));
  for (const relation of props.trace.relations) {
    if (
      relation.kind === 'parent-child' &&
      relation.callIds[0] === props.call.id
    ) {
      const childId = relation.callIds[1];
      if (childId) {
        childIds.add(childId);
      }
    }
  }
  return props.trace.calls.filter((candidate) => childIds.has(candidate.id));
});

const parentLabel = computed(() => {
  const parentId = relationParentId.value;
  if (!parentId) {
    return '未知（无显式父级证据）';
  }
  return parentCall.value
    ? `${parentCall.value.name} · ${parentCall.value.id}`
    : parentId;
});

const childLabel = computed(() => {
  if (childCalls.value.length === 0) {
    return '无显式子调用';
  }
  return childCalls.value
    .map((child) => `${child.name} · ${child.id}`)
    .join('；');
});

const evidenceLabel = computed(() => {
  if (!props.call || !props.trace) {
    return '未知';
  }
  const citedRelations = props.trace.relations.filter(
    (relation) =>
      relation.kind === 'parent-child' &&
      relation.callIds.includes(props.call?.id ?? '')
  );
  const evidence = new Set(
    citedRelations.map((relation) => relation.evidence)
  );
  if (props.call.parentCallId) {
    evidence.add('nestedCalls');
  }
  if (directChildCalls.value.length > 0) {
    evidence.add('nestedCalls');
  }
  return evidence.size > 0 ? [...evidence].join(' / ') : '未知';
});

const tokenSummary = computed(() => {
  if (!props.call || props.call.type !== 'model') {
    return '未知';
  }
  const usage = props.call.model.usage;
  return [
    `总计 ${formatNullableNumber(usage.totalTokens)}`,
    `输入 ${formatNullableNumber(usage.input)}`,
    `输出 ${formatNullableNumber(usage.output)}`,
    `缓存读取 ${formatNullableNumber(usage.cacheRead)}`,
    `缓存写入 ${formatNullableNumber(usage.cacheWrite)}`,
    `推理 ${formatNullableNumber(usage.reasoning)}`
  ].join(' · ');
});

function formatNullableNumber(value: number | null): string {
  return value === null ? '未知' : String(value);
}

function firstOutputTypeLabel(value: FirstOutputType): string {
  return {
    thinking: '思考',
    text: '文本',
    tool_call: '工具调用',
    unknown: '未知'
  }[value];
}
</script>

<style scoped>
.call-detail {
  min-height: 100%;
  padding: 1rem;
}

.call-detail__empty {
  margin-top: 3rem;
  color: #657185;
  text-align: center;
}

.call-detail__empty-mark {
  display: grid;
  width: 3rem;
  height: 3rem;
  margin: 0 auto 0.8rem;
  place-items: center;
  border: 1px dashed #aab6c5;
  border-radius: 50%;
  font-size: 1.25rem;
}

.call-detail__empty h2 {
  margin: 0 0 0.45rem;
  color: #28364b;
  font-size: 1rem;
}

.call-detail__empty p {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.6;
}

.call-detail__header {
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-color);
}

.call-detail__eyebrow {
  margin: 0 0 0.3rem;
  color: #68768a;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.call-detail__header h2 {
  overflow-wrap: anywhere;
  margin: 0 0 0.7rem;
  font-size: 1.1rem;
}

.call-detail__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.status-badge,
.neutral-badge {
  padding: 0.24rem 0.48rem;
  border-radius: 999px;
  font-size: 0.7rem;
}

.status-badge {
  background: #e7f3ec;
  color: #226b49;
}

.status-badge--failed {
  background: #fdeaea;
  color: #9b2525;
}

.status-badge--cancelled {
  background: #f8efdf;
  color: #8a5b13;
}

.status-badge--unknown,
.neutral-badge {
  background: #edf0f4;
  color: #536176;
}

.hidden-notice {
  margin-top: 0.75rem;
  padding: 0.55rem 0.65rem;
  border: 1px solid #d9c28f;
  border-radius: 0.5rem;
  background: #fff9eb;
  color: #75551c;
  font-size: 0.72rem;
  line-height: 1.5;
}

.hidden-notice--fold {
  border-color: #c7d1e0;
  background: #f2f6fb;
  color: #405b7e;
}

.detail-section {
  margin-top: 1rem;
  padding-top: 0.4rem;
}

.detail-section h3 {
  margin: 0 0 0.45rem;
  color: #39485d;
  font-size: 0.78rem;
  letter-spacing: 0.02em;
}

.detail-facts {
  display: grid;
  gap: 0;
  margin: 0;
}

.detail-facts div {
  display: grid;
  grid-template-columns: 6rem minmax(0, 1fr);
  gap: 0.55rem;
  padding: 0.56rem 0;
  border-bottom: 1px solid #e3e7ed;
}

.detail-facts dt {
  color: #768195;
  font-size: 0.7rem;
}

.detail-facts dd {
  overflow-wrap: anywhere;
  margin: 0;
  color: #2e3b4d;
  font-size: 0.75rem;
}

.detail-facts .summary-value {
  max-height: 7rem;
  overflow: auto;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.68rem;
  white-space: pre-wrap;
}

.unknown-value {
  color: #8a5b13 !important;
  font-weight: 700;
}

.metric-note,
.relation-note {
  margin: 0.55rem 0 0;
  color: #6a7689;
  font-size: 0.69rem;
  line-height: 1.5;
}

.summary-card {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.45rem;
  padding: 0.6rem;
  border: 1px solid #dde3ea;
  border-radius: 0.5rem;
  background: #f8fafc;
}

.summary-card--error {
  border-color: #ebcaca;
  background: #fff7f7;
}

.summary-card strong {
  color: #546276;
  font-size: 0.69rem;
}

.summary-card pre {
  max-height: 12rem;
  margin: 0;
  overflow: auto;
  color: #2e3b4d;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.68rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
