<template>
  <button
    type="button"
    class="overview-call"
    :class="{
      'overview-call--selected': selected,
      'overview-call--failed': call.status === 'failed',
      'overview-call--model': call.type === 'model',
      'overview-call--tool': call.type === 'tool'
    }"
    :data-overview-call-id="call.id"
    :style="buttonStyle"
    :aria-pressed="selected"
    :aria-label="label"
    :title="label"
    @click="$emit('select', call.id)"
  >
    <span class="overview-call__bar">
      <span
        v-if="call.type === 'model' && layout.ttftRatioPercent > 0"
        class="overview-call__ttft"
        :style="{ width: `${layout.ttftRatioPercent}%` }"
        aria-hidden="true"
      />
      <span
        v-if="layout.parallelGroupSize > 1"
        class="overview-call__parallel"
        aria-hidden="true"
      >∥{{ layout.parallelGroupSize }}</span>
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

const props = defineProps<{
  call: Call;
  layout: TimelineCallLayout;
  selected: boolean;
}>();

defineEmits<{
  select: [callId: string];
}>();

const buttonStyle = computed<CSSProperties>(() => ({
  left: `${props.layout.leftPercent}%`,
  width: `max(4px, ${props.layout.widthPercent}%)`,
  top: `calc(${props.layout.laneRow} * 0.92rem)`
}));

const label = computed(() =>
  [
    props.call.name,
    props.call.type === 'model' ? '模型调用' : '工具调用',
    statusLabel(props.call.status),
    `开始 ${formatTimestamp(props.call.startedAt)}`,
    `持续 ${formatDuration(props.call.durationMs)}`,
    props.call.type === 'model'
      ? `首 Token ${formatDuration(props.call.model.ttftMs)}`
      : ''
  ]
    .filter(Boolean)
    .join('，')
);
</script>

<style scoped>
.overview-call {
  position: absolute;
  height: 0.78rem;
  padding: 0;
  border: 0;
  border-radius: 0.18rem;
  background: transparent;
  cursor: pointer;
}

.overview-call:hover,
.overview-call:focus-visible {
  z-index: 20;
  outline: 1px solid #315d95;
  outline-offset: 1px;
}

.overview-call--selected {
  z-index: 18;
  outline: 2px solid #e39a2d;
  outline-offset: 1px;
}

.overview-call__bar {
  position: absolute;
  inset: 0;
  display: block;
  overflow: hidden;
  min-width: 4px;
  border-radius: inherit;
}

.overview-call--model .overview-call__bar {
  background: #a9c2df;
}

.overview-call--tool .overview-call__bar {
  background: #8bbca5;
}

.overview-call--failed .overview-call__bar {
  box-shadow: inset 0 0 0 1.5px #b63e3e;
}

.overview-call__ttft {
  position: absolute;
  inset: 0 auto 0 0;
  min-width: 0;
  background: #365f91;
}

.overview-call__parallel {
  position: relative;
  z-index: 2;
  display: block;
  overflow: hidden;
  padding: 0 0.12rem;
  color: #16314f;
  font-size: 0.45rem;
  line-height: 0.78rem;
  white-space: nowrap;
}
</style>
