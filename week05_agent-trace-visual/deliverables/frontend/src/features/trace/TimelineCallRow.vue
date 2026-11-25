<template>
  <button
    type="button"
    class="timeline-call"
    :class="{
      'timeline-call--selected': selected,
      'timeline-call--failed': call.status === 'failed'
    }"
    :data-call-id="call.id"
    :aria-pressed="selected"
    :aria-label="accessibleLabel"
    :title="accessibleLabel"
    @click="$emit('select', call.id)"
  >
    <span class="timeline-call__label">
      <span
        class="type-mark"
        :class="`type-mark--${call.type}`"
        aria-hidden="true"
      >
        {{ call.type === 'model' ? 'M' : 'T' }}
      </span>
      <span class="timeline-call__label-copy">
        <span class="timeline-call__name">{{ call.name }}</span>
        <span class="timeline-call__subline">
          <span :class="`status-text status-text--${call.status}`">
            {{ statusLabel(call.status) }}
          </span>
          <span>{{ call.type === 'model' ? '模型调用' : '工具调用' }}</span>
          <span
            v-if="layout.parallelGroupSize > 1"
            class="parallel-badge"
          >
            并行组 {{ layout.parallelGroupSize }}
          </span>
        </span>
        <span
          v-if="parentName"
          class="timeline-call__relation"
        >
          子调用 · 父：{{ parentName }}
        </span>
        <span
          v-if="summaryText"
          class="timeline-call__summary"
        >
          {{ summaryText }}
        </span>
      </span>
    </span>

    <span class="timeline-call__track">
      <span
        class="timeline-call__bar"
        :class="`timeline-call__bar--${call.type}`"
        :style="barStyle"
      >
        <span
          v-if="layout.parallelGroupSize > 1"
          class="timeline-call__bar-mark"
        >
          并行
        </span>
      </span>
    </span>

    <span class="timeline-call__timing">
      <span>{{ formatTimestamp(call.startedAt) }}</span>
      <span>{{ formatDuration(call.durationMs) }}</span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from 'vue';
import type { Call } from '@pi-trace-visual/shared';
import {
  formatDuration,
  formatTimestamp,
  statusLabel,
  type TimelineCallLayout
} from './trace-data';

const props = withDefaults(
  defineProps<{
    call: Call;
    layout: TimelineCallLayout;
    selected: boolean;
    parentName?: string | null;
  }>(),
  {
    parentName: null
  }
);

defineEmits<{
  select: [callId: string];
}>();

const barStyle = computed<CSSProperties>(() => ({
  left: `${props.layout.leftPercent}%`,
  width: `max(3px, ${props.layout.widthPercent}%)`
}));

const summaryText = computed(() => {
  const evidence =
    props.call.type === 'tool'
      ? props.call.tool.errorSummary ||
        props.call.tool.resultSummary ||
        props.call.tool.argumentsSummary ||
        props.call.errorSummary
      : props.call.outputSummary ||
        props.call.errorSummary ||
        props.call.inputSummary;
  const first = props.call.inputSummary.trim();
  const second = evidence?.trim() ?? '';

  if (first && second && first !== second) {
    return `${first} → ${second}`;
  }
  return first || second;
});

const accessibleLabel = computed(() => {
  const details = [
    props.call.name,
    props.call.type === 'model' ? '模型调用' : '工具调用',
    statusLabel(props.call.status),
    `开始 ${formatTimestamp(props.call.startedAt)}`,
    `持续 ${formatDuration(props.call.durationMs)}`
  ];
  if (props.call.type === 'model') {
    details.push(
      `首 Token ${formatDuration(props.call.model.ttftMs)}`,
      `生成 ${formatDuration(props.call.model.generationMs)}`
    );
  }
  if (props.parentName) {
    details.push(`父调用 ${props.parentName}`);
  }
  if (summaryText.value) {
    details.push(`概要 ${summaryText.value}`);
  }
  return details.join('，');
});
</script>

<style scoped>
.timeline-call {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr) 6.4rem;
  gap: 0.8rem;
  align-items: center;
  padding: 0.58rem 0.6rem;
  border: 0;
  border-bottom: 1px solid #e4e8ee;
  background: #fff;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.timeline-call:hover,
.timeline-call:focus-visible {
  background: #f5f8fc;
}

.timeline-call--selected {
  background: #edf4ff;
  box-shadow: inset 3px 0 #376dbd;
}

.timeline-call--failed .timeline-call__name {
  color: #992e2e;
}

.timeline-call__label {
  position: sticky;
  z-index: 3;
  left: 0;
  display: flex;
  min-width: 0;
  gap: 0.55rem;
  align-items: flex-start;
  background: inherit;
}

.type-mark {
  display: grid;
  width: 1.55rem;
  height: 1.55rem;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 0.45rem;
  font-size: 0.68rem;
  font-weight: 800;
}

.type-mark--model {
  background: #dfeaf9;
  color: #2d5f9e;
}

.type-mark--tool {
  background: #e0f0e8;
  color: #2d7454;
}

.timeline-call__label-copy {
  display: grid;
  min-width: 0;
  gap: 0.2rem;
}

.timeline-call__name {
  overflow: hidden;
  font-size: 0.78rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-call__subline {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: center;
  color: #748094;
  font-size: 0.68rem;
}

.status-text {
  color: #28704f;
  font-weight: 700;
}

.status-text--failed {
  color: #a32626;
}

.status-text--cancelled {
  color: #91631d;
}

.status-text--unknown {
  color: #687487;
}

.parallel-badge {
  padding: 0.05rem 0.28rem;
  border-radius: 999px;
  background: #e7ecf4;
  color: #4f5e73;
}

.timeline-call__relation {
  overflow: hidden;
  color: #536c8e;
  font-size: 0.66rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-call__summary {
  overflow: hidden;
  max-width: 34rem;
  color: #56677d;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.64rem;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.timeline-call__track {
  position: relative;
  display: block;
  height: 1.55rem;
  border-radius: 0.35rem;
  background:
    linear-gradient(to right, transparent calc(25% - 1px), #e7ebf0 25%, transparent calc(25% + 1px)),
    linear-gradient(to right, transparent calc(50% - 1px), #e7ebf0 50%, transparent calc(50% + 1px)),
    linear-gradient(to right, transparent calc(75% - 1px), #e7ebf0 75%, transparent calc(75% + 1px)),
    #f8fafc;
}

.timeline-call__bar {
  position: absolute;
  top: 0.28rem;
  bottom: 0.28rem;
  overflow: hidden;
  min-width: 3px;
  border-radius: 0.29rem;
}

.timeline-call__bar--model {
  background: #5278aa;
}

.timeline-call__bar--tool {
  background: #6ba187;
}

.timeline-call:has(.parallel-badge) .timeline-call__bar {
  box-shadow: 0 0 0 1px rgb(48 66 90 / 14%);
}

.timeline-call__bar-mark {
  display: block;
  overflow: hidden;
  padding: 0 0.25rem;
  color: #fff;
  font-size: 0.58rem;
  line-height: 1rem;
  text-align: center;
  text-overflow: clip;
  white-space: nowrap;
}

.timeline-call__timing {
  display: grid;
  gap: 0.16rem;
  color: #5c697c;
  font-family:
    "SFMono-Regular",
    Consolas,
    monospace;
  font-size: 0.63rem;
  text-align: right;
  white-space: nowrap;
}
</style>
