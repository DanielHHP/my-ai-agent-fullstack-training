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
        <h2>调用密度</h2>
      </div>
      <p>{{ scopeLabel }} · {{ buckets.length }} 个桶 · 点击定位</p>
    </header>

    <div class="trace-overview__track">
      <span
        v-if="selectedRatio !== null"
        class="trace-overview__selected"
        :style="{ left: `${selectedRatio * 100}%` }"
        aria-hidden="true"
      />
      <button
        v-for="(bucket, index) in buckets"
        :key="index"
        type="button"
        class="overview-bucket"
        :class="{ 'overview-bucket--error': bucket.errorCount > 0 }"
        :aria-label="bucketLabel(bucket, index)"
        :title="bucketLabel(bucket, index)"
        @click="$emit('seek', (bucket.startRatio + bucket.endRatio) / 2)"
      >
        <span
          class="overview-bucket__bar overview-bucket__bar--model"
          :style="{ height: `${barHeight(bucket.modelCount)}%` }"
        />
        <span
          class="overview-bucket__bar overview-bucket__bar--tool"
          :style="{ height: `${barHeight(bucket.toolCount)}%` }"
        />
      </button>
    </div>

    <footer class="trace-overview__footer">
      <span>0</span>
      <span>Trace 时间范围 {{ formatDuration(bounds.durationMs) }}</span>
      <span>{{ formatDuration(bounds.durationMs) }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Call, TraceView } from '@pi-trace-visual/shared';
import {
  buildOverviewBuckets,
  formatDuration,
  getTraceBounds,
  type OverviewBucket
} from './trace-data';

const props = defineProps<{
  trace: TraceView;
  selectedCallId: string | null;
  calls?: Call[];
}>();

defineEmits<{
  seek: [ratio: number];
}>();

const buckets = computed(() =>
  buildOverviewBuckets(props.trace, 24, props.calls)
);
const bounds = computed(() => getTraceBounds(props.trace));
const maxBucketCount = computed(() =>
  Math.max(1, ...buckets.value.map((bucket) => bucket.callCount))
);

const selectedRatio = computed(() => {
  if (!props.selectedCallId) {
    return null;
  }
  const selectedCall = props.trace.calls.find(
    (call) => call.id === props.selectedCallId
  );
  if (!selectedCall) {
    return null;
  }
  const startedAt = Date.parse(selectedCall.startedAt);
  if (!Number.isFinite(startedAt)) {
    return null;
  }
  return Math.min(
    1,
    Math.max(0, (startedAt - bounds.value.startMs) / bounds.value.durationMs)
  );
});
const scopeLabel = computed(() =>
  props.calls && props.calls.length !== props.trace.calls.length
    ? `局部调用 ${props.calls.length} / 全部 ${props.trace.calls.length}`
    : '全量调用密度'
);

function barHeight(count: number): number {
  return count === 0 ? 4 : Math.max(14, count / maxBucketCount.value * 100);
}

function bucketLabel(bucket: OverviewBucket, index: number): string {
  return [
    `时间桶 ${index + 1}`,
    `${bucket.modelCount} 个模型调用`,
    `${bucket.toolCount} 个工具调用`,
    `${bucket.errorCount} 个失败`
  ].join('，');
}
</script>

<style scoped>
.trace-overview {
  display: grid;
  gap: 0.6rem;
  padding: 0.9rem;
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
  font-size: 0.92rem;
}

.trace-overview__header > p,
.trace-overview__footer {
  color: #728094;
  font-size: 0.7rem;
}

.trace-overview__eyebrow {
  margin-bottom: 0.2rem;
  color: #68768a;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.trace-overview__track {
  position: relative;
  display: grid;
  height: 3.4rem;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 2px;
  align-items: end;
  padding: 0.35rem;
  border: 1px solid #dce2e9;
  border-radius: 0.55rem;
  background:
    linear-gradient(to right, #edf1f5 1px, transparent 1px) 0 0 / 10% 100%,
    #f8fafc;
}

.trace-overview__selected {
  position: absolute;
  z-index: 2;
  top: 0.2rem;
  bottom: 0.2rem;
  width: 2px;
  border-radius: 2px;
  background: #e59b2f;
  box-shadow: 0 0 0 2px rgb(229 155 47 / 16%);
  transform: translateX(-1px);
}

.overview-bucket {
  position: relative;
  display: flex;
  height: 100%;
  gap: 1px;
  align-items: end;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  cursor: pointer;
}

.overview-bucket:hover,
.overview-bucket:focus-visible {
  outline: 1px solid #5278aa;
  outline-offset: 1px;
}

.overview-bucket__bar {
  display: block;
  min-height: 2px;
  flex: 1;
  border-radius: 2px 2px 0 0;
}

.overview-bucket__bar--model {
  background: #5278aa;
}

.overview-bucket__bar--tool {
  background: #71a58e;
}

.overview-bucket--error {
  box-shadow: inset 0 -3px #c23b3b;
}

.trace-overview__footer span:nth-child(2) {
  color: #4c5c71;
}
</style>
