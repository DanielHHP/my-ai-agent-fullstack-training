<template>
  <section
    class="trace-overview"
    aria-label="Trace 压缩总览"
  >
    <header class="trace-overview__header">
      <div>
        <p class="trace-overview__eyebrow">
          压缩总览
        </p>
        <h2>模型与工具调用密度</h2>
      </div>
      <p>{{ scopeLabel }} · {{ timeModeLabel }}</p>
    </header>

    <div class="trace-overview__legend">
      <span class="trace-overview__legend-model">模型调用</span>
      <span class="trace-overview__legend-ttft">首 Token 延迟</span>
      <span class="trace-overview__legend-tool">工具调用</span>
      <span class="trace-overview__legend-note">
        等宽模式下调用条等宽，TTFT 块保持真实耗时占比。
      </span>
    </div>

    <div
      v-for="lane in lanes"
      :key="lane.type"
      class="overview-lane"
      :data-lane-type="lane.type"
    >
      <header class="overview-lane__header">
        <span>{{ lane.label }}</span>
        <strong>{{ lane.calls.length }}</strong>
      </header>
      <div
        class="overview-lane__track"
        :style="laneStyle(lane.calls)"
      >
        <OverviewCallBar
          v-for="call in lane.calls"
          :key="call.id"
          :call="call"
          :layout="layoutFor(call)"
          :selected="call.id === selectedCallId"
          @select="$emit('select-call', $event)"
        />
        <span
          v-if="lane.calls.length === 0"
          class="overview-lane__empty"
        >
          无{{ lane.label }}
        </span>
      </div>
    </div>

    <footer class="trace-overview__footer">
      <span>0</span>
      <span>Trace 时间范围 {{ formatDuration(bounds.durationMs) }}</span>
      <span>{{ formatDuration(bounds.durationMs) }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from 'vue';
import type { Call, TraceView } from '@pi-trace-visual/shared';
import type { TimeMode } from '../../stores/view';
import OverviewCallBar from './OverviewCallBar.vue';
import {
  calculateTimelineLayout,
  formatDuration,
  type TimelineCallLayout
} from './trace-data';

const props = withDefaults(
  defineProps<{
    trace: TraceView;
    selectedCallId: string | null;
    calls?: Call[];
    timeMode?: TimeMode;
  }>(),
  {
    calls: undefined,
    timeMode: 'duration'
  }
);

defineEmits<{
  'select-call': [callId: string];
}>();

const visibleCalls = computed(() => props.calls ?? props.trace.calls);
const layout = computed(() =>
  calculateTimelineLayout(
    props.trace,
    props.timeMode,
    visibleCalls.value
  )
);
const bounds = computed(() => layout.value.bounds);
const lanes = computed(() => [
  {
    type: 'model' as const,
    label: '模型调用',
    calls: visibleCalls.value.filter((call) => call.type === 'model')
  },
  {
    type: 'tool' as const,
    label: '工具调用',
    calls: visibleCalls.value.filter((call) => call.type === 'tool')
  }
]);
const scopeLabel = computed(() =>
  visibleCalls.value.length !== props.trace.calls.length
    ? `局部调用 ${visibleCalls.value.length} / 全部 ${props.trace.calls.length}`
    : `全量调用 ${props.trace.calls.length}`
);
const timeModeLabel = computed(() =>
  props.timeMode === 'equal-step' ? '等宽步骤' : '真实时长'
);

function layoutFor(call: Call): TimelineCallLayout {
  const result = layout.value.byCallId.get(call.id);
  if (!result) {
    throw new Error(`OVERVIEW_CALL_LAYOUT_MISSING:${call.id}`);
  }
  return result;
}

function laneStyle(calls: Call[]): CSSProperties {
  const rowCount =
    calls.reduce(
      (maximum, call) => Math.max(maximum, layoutFor(call).laneRow + 1),
      0
    ) || 1;
  return {
    minHeight: `calc(${rowCount} * 0.92rem + 0.25rem)`
  };
}
</script>

<style scoped>
.trace-overview {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--border-color);
  border-radius: 0.8rem;
  background: #fff;
}

.trace-overview__header,
.trace-overview__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.trace-overview__header h2,
.trace-overview__header p,
.trace-overview__eyebrow {
  margin: 0;
}

.trace-overview__header h2 {
  font-size: 0.9rem;
}

.trace-overview__header > p,
.trace-overview__footer {
  color: #728094;
  font-size: 0.68rem;
}

.trace-overview__eyebrow {
  margin-bottom: 0.18rem;
  color: #68768a;
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.trace-overview__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.65rem;
  align-items: center;
  color: #657286;
  font-size: 0.63rem;
}

.trace-overview__legend span:not(.trace-overview__legend-note) {
  display: inline-flex;
  gap: 0.22rem;
  align-items: center;
  font-weight: 700;
}

.trace-overview__legend span:not(.trace-overview__legend-note)::before {
  width: 0.65rem;
  height: 0.38rem;
  border-radius: 0.12rem;
  content: "";
}

.trace-overview__legend-model::before {
  background: #a9c2df;
}

.trace-overview__legend-ttft::before {
  background: #365f91;
}

.trace-overview__legend-tool::before {
  background: #8bbca5;
}

.trace-overview__legend-note {
  color: #7c8797;
}

.overview-lane {
  display: grid;
  grid-template-columns: 4.8rem minmax(0, 1fr);
  gap: 0.45rem;
  align-items: start;
}

.overview-lane__header {
  display: flex;
  gap: 0.3rem;
  align-items: center;
  padding-top: 0.12rem;
  color: #536176;
  font-size: 0.66rem;
  font-weight: 700;
}

.overview-lane__header strong {
  display: grid;
  min-width: 1.1rem;
  height: 1.1rem;
  place-items: center;
  border-radius: 999px;
  background: #e8edf4;
  color: #41536a;
  font-size: 0.58rem;
}

.overview-lane__track {
  position: relative;
  min-width: 0;
  border: 1px solid #dce3eb;
  border-radius: 0.38rem;
  background:
    linear-gradient(to right, transparent calc(25% - 1px), #e9edf2 25%, transparent calc(25% + 1px)),
    linear-gradient(to right, transparent calc(50% - 1px), #e9edf2 50%, transparent calc(50% + 1px)),
    linear-gradient(to right, transparent calc(75% - 1px), #e9edf2 75%, transparent calc(75% + 1px)),
    #f8fafc;
}

.overview-lane__empty {
  position: absolute;
  top: 50%;
  left: 0.5rem;
  color: #8a95a5;
  font-size: 0.63rem;
  transform: translateY(-50%);
}

.trace-overview__footer span:nth-child(2) {
  color: #4c5c71;
}
</style>
