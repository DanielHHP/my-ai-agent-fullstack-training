<template>
  <section
    class="turn-timeline"
    aria-label="按 Turn 分组的瀑布时间轴"
  >
    <div
      v-if="segments.length > 1"
      class="segment-navigation"
      aria-live="polite"
    >
      <p>
        大型 Trace 分段渲染：
        {{ activeSegmentIndex + 1 }} / {{ segments.length }} 段，
        当前 {{ activeSegmentCallCount }} Call
      </p>
      <div>
        <button
          type="button"
          :disabled="activeSegmentIndex === 0"
          @click="setSegment(activeSegmentIndex - 1)"
        >
          上一段
        </button>
        <button
          type="button"
          :disabled="activeSegmentIndex === segments.length - 1"
          @click="setSegment(activeSegmentIndex + 1)"
        >
          下一段
        </button>
      </div>
    </div>

    <div
      ref="timelineScroll"
      class="turn-timeline__scroll"
    >
      <div
        class="turn-timeline__canvas"
        :style="canvasStyle"
      >
        <section
          v-for="group in activeGroups"
          :key="`${group.id}-${group.continuation}`"
          class="turn-group"
        >
          <header class="turn-group__header">
            <div>
              <p class="turn-group__eyebrow">
                {{ group.turn ? `Turn ${group.turn.index}` : '归属异常' }}
                <span v-if="group.totalParts > 1">
                  · 分段 {{ group.continuation }}/{{ group.totalParts }}
                </span>
              </p>
              <h3>{{ group.label }}</h3>
            </div>
            <div class="turn-group__meta">
              <span>{{ group.calls.length }} Call</span>
              <span v-if="group.turn">
                {{ formatDuration(group.turn.durationMs) }}
              </span>
              <span
                v-if="group.turn"
                :class="`turn-status turn-status--${group.turn.status}`"
              >
                {{ statusLabel(group.turn.status) }}
              </span>
            </div>
          </header>

          <p
            v-if="group.calls.length === 0"
            class="turn-group__empty"
          >
            此 Turn 没有调用记录。
          </p>
          <TimelineCallRow
            v-for="call in group.calls"
            :key="call.id"
            :call="call"
            :layout="layoutFor(call.id)"
            :selected="call.id === selectedCallId"
            :parent-name="parentName(call)"
            @select="$emit('select-call', $event)"
          />
        </section>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { Call, TraceView } from '@pi-trace-visual/shared';
import type { TimeMode } from '../../stores/view';
import TimelineCallRow from './TimelineCallRow.vue';
import {
  calculateTimelineLayout,
  findSegmentForCall,
  formatDuration,
  FULL_RENDER_CALL_LIMIT,
  groupCallsByTurn,
  segmentTurnGroups,
  SEGMENT_CALL_LIMIT,
  statusLabel,
  type TimelineCallLayout
} from './trace-data';

const props = defineProps<{
  trace: TraceView;
  timeMode: TimeMode;
  zoom: number;
  selectedCallId: string | null;
}>();

defineEmits<{
  'select-call': [callId: string];
}>();

const timelineScroll = ref<HTMLElement | null>(null);
const activeSegmentIndex = ref(0);

const layout = computed(() =>
  calculateTimelineLayout(props.trace, props.timeMode)
);
const allGroups = computed(() => groupCallsByTurn(props.trace));
const segments = computed(() =>
  segmentTurnGroups(
    allGroups.value,
    props.trace.calls.length > FULL_RENDER_CALL_LIMIT
      ? SEGMENT_CALL_LIMIT
      : Number.MAX_SAFE_INTEGER
  )
);
const activeGroups = computed(
  () => segments.value[activeSegmentIndex.value] ?? []
);
const activeSegmentCallCount = computed(() =>
  activeGroups.value.reduce((count, group) => count + group.calls.length, 0)
);
const canvasStyle = computed(() => {
  if (props.timeMode === 'equal-step') {
    return {
      width: `${props.zoom * 100}%`,
      minWidth: `${layout.value.stepCount * 52 * props.zoom}px`
    };
  }
  return {
    width: `${props.zoom * 100}%`
  };
});

watch(
  () => props.selectedCallId,
  (callId) => {
    if (callId) {
      activeSegmentIndex.value = findSegmentForCall(
        segments.value,
        callId
      );
    }
  },
  { immediate: true }
);

watch(
  () => props.trace.traceId,
  () => {
    activeSegmentIndex.value = 0;
  }
);

function layoutFor(callId: string): TimelineCallLayout {
  return (
    layout.value.byCallId.get(callId) ?? {
      call: props.trace.calls.find((call) => call.id === callId) as Call,
      startOffsetMs: 0,
      leftPercent: 0,
      widthPercent: 0,
      stepIndex: 0,
      stepCount: 0,
      parallelGroupSize: 1
    }
  );
}

function parentName(call: Call): string | null {
  if (!call.parentCallId) {
    return null;
  }
  return (
    props.trace.calls.find((candidate) => candidate.id === call.parentCallId)
      ?.name ?? call.parentCallId
  );
}

function setSegment(index: number): void {
  activeSegmentIndex.value = Math.min(
    segments.value.length - 1,
    Math.max(0, index)
  );
}

async function locateSelected(): Promise<void> {
  if (!props.selectedCallId) {
    return;
  }
  activeSegmentIndex.value = findSegmentForCall(
    segments.value,
    props.selectedCallId
  );
  await nextTick();
  const rows = timelineScroll.value?.querySelectorAll<HTMLElement>(
    '[data-call-id]'
  );
  const selectedRow = rows
    ? [...rows].find(
        (row) => row.dataset.callId === props.selectedCallId
      )
    : null;
  if (!selectedRow || !timelineScroll.value) {
    return;
  }

  const container = timelineScroll.value;
  const rowRect = selectedRow.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  container.scrollTo?.({
    left:
      container.scrollLeft +
      rowRect.left -
      containerRect.left -
      container.clientWidth / 2 +
      rowRect.width / 2,
    top:
      container.scrollTop +
      rowRect.top -
      containerRect.top -
      container.clientHeight / 2 +
      rowRect.height / 2,
    behavior: 'smooth'
  });
}

async function seekToRatio(ratio: number): Promise<void> {
  if (!timelineScroll.value) {
    return;
  }
  const maxScroll =
    timelineScroll.value.scrollWidth - timelineScroll.value.clientWidth;
  timelineScroll.value.scrollTo?.({
    left: maxScroll * Math.min(1, Math.max(0, ratio)),
    behavior: 'smooth'
  });
}

defineExpose({
  locateSelected,
  seekToRatio
});
</script>

<style scoped>
.turn-timeline {
  overflow: hidden;
  min-width: 0;
  max-width: 100%;
  border: 1px solid var(--border-color);
  border-radius: 0.8rem;
  background: #fff;
}

.segment-navigation {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 0.8rem;
  border-bottom: 1px solid #dfe4eb;
  background: #f4f7fa;
}

.segment-navigation p {
  margin: 0;
  color: #536176;
  font-size: 0.74rem;
}

.segment-navigation div {
  display: flex;
  gap: 0.35rem;
}

.segment-navigation button {
  padding: 0.32rem 0.55rem;
  border: 1px solid #b9c5d5;
  border-radius: 0.42rem;
  background: #fff;
  color: #34475f;
  font: inherit;
  font-size: 0.72rem;
  cursor: pointer;
}

.segment-navigation button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.turn-timeline__scroll {
  overflow: auto;
  max-height: min(68vh, 52rem);
  scrollbar-color: #9ba8b9 #eef1f5;
}

.turn-timeline__canvas {
  width: 100%;
}

.turn-group__header {
  position: sticky;
  z-index: 5;
  left: 0;
  display: flex;
  gap: 1rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.68rem 0.8rem;
  border-top: 1px solid #dfe4eb;
  border-bottom: 1px solid #dfe4eb;
  background: #edf1f5;
}

.turn-group:first-child .turn-group__header {
  border-top: 0;
}

.turn-group__eyebrow,
.turn-group__header h3 {
  margin: 0;
}

.turn-group__eyebrow {
  color: #6a778a;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.turn-group__header h3 {
  margin-top: 0.16rem;
  font-size: 0.85rem;
}

.turn-group__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  align-items: center;
  color: #5d6b7f;
  font-size: 0.69rem;
}

.turn-status {
  padding: 0.12rem 0.35rem;
  border-radius: 999px;
  background: #deeee5;
  color: #296d4e;
}

.turn-status--failed {
  background: #f8dddd;
  color: #982c2c;
}

.turn-status--cancelled {
  background: #f6ecd8;
  color: #875b19;
}

.turn-status--unknown {
  background: #e6e9ee;
  color: #5e697b;
}

.turn-group__empty {
  margin: 0;
  padding: 0.8rem;
  color: #788497;
  font-size: 0.75rem;
}

@media (max-width: 767px) {
  .turn-timeline {
    border-radius: 0.55rem;
  }

  .turn-group__header {
    position: relative;
  }
}
</style>
