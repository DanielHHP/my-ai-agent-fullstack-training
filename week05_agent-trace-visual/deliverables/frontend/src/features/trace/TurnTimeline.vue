<template>
  <section
    class="turn-timeline"
    aria-label="按 Turn 分组的瀑布调用列表"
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
      v-if="effectiveVisibleCalls.length === 0"
      class="turn-timeline__zero"
      role="status"
    >
      <strong>未找到匹配调用</strong>
      <span>Trace 汇总和时间范围仍保留全量数据。</span>
      <button
        type="button"
        @click="$emit('clear-filter')"
      >
        清空筛选
      </button>
    </div>

    <div
      v-else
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
          :data-turn-id="group.id"
        >
          <header class="turn-group__header">
            <button
              v-if="foldMode === 'turn'"
              type="button"
              class="turn-group__fold"
              :aria-expanded="!isTurnFolded(group)"
              :aria-controls="`turn-calls-${group.id}`"
              @click="$emit('toggle-turn', group.id)"
            >
              <span>
                <span class="turn-group__eyebrow">
                  {{ group.turn ? `Turn ${group.turn.index}` : '归属异常' }}
                  <span v-if="group.totalParts > 1">
                    · 分段 {{ group.continuation }}/{{ group.totalParts }}
                  </span>
                </span>
                <strong>{{ group.label }}</strong>
              </span>
              <span aria-hidden="true">
                {{ isTurnFolded(group) ? '展开' : '折叠' }}
              </span>
            </button>
            <div
              v-else
              class="turn-group__static-title"
            >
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
            v-if="selectedInFoldedContent(group)"
            class="turn-group__selected-hint"
            role="status"
          >
            已选中调用在折叠内容中
          </p>

          <div
            v-if="!isTurnFolded(group)"
            :id="`turn-calls-${group.id}`"
            class="turn-group__calls"
          >
            <template
              v-for="item in displayItems(group)"
              :key="item.key"
            >
              <button
                v-if="item.kind === 'tool-summary'"
                type="button"
                class="tool-fold-summary"
                :aria-expanded="!isToolGroupFolded(group.id)"
                :aria-controls="`turn-calls-${group.id}`"
                @click="$emit('toggle-tool-group', group.id)"
              >
                <span>
                  <strong>{{ toolCalls(group).length }} 个工具调用</strong>
                  <small>
                    {{ isToolGroupFolded(group.id) ? '点击恢复折叠前的调用与选中状态' : '点击收起工具调用，模型调用始终显示' }}
                  </small>
                </span>
                <span aria-hidden="true">
                  {{ isToolGroupFolded(group.id) ? '展开' : '收起' }}
                </span>
              </button>
              <TimelineCallRow
                v-else
                :call="item.call"
                :layout="layoutFor(item.call.id)"
                :selected="item.call.id === selectedCallId"
                :parent-name="parentName(item.call)"
                @select="$emit('select-call', $event)"
              />
            </template>
          </div>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { Call, TraceView } from '@pi-trace-visual/shared';
import type { FoldMode, TimeMode } from '../../stores/view';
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
  type TimelineCallLayout,
  type TurnCallGroup
} from './trace-data';

const props = withDefaults(
  defineProps<{
    trace: TraceView;
    visibleCalls?: Call[];
    timeMode: TimeMode;
    foldMode?: FoldMode;
    foldedTurnIds?: string[];
    collapsedToolTurnIds?: string[];
    zoom: number;
    selectedCallId: string | null;
  }>(),
  {
    visibleCalls: undefined,
    foldMode: 'turn',
    foldedTurnIds: () => [],
    collapsedToolTurnIds: () => []
  }
);

defineEmits<{
  'select-call': [callId: string];
  'toggle-turn': [turnId: string];
  'toggle-tool-group': [turnId: string];
  'clear-filter': [];
}>();

const timelineScroll = ref<HTMLElement | null>(null);
const activeSegmentIndex = ref(0);

type DisplayItem =
  | {
      kind: 'call';
      key: string;
      call: Call;
    }
  | {
      kind: 'tool-summary';
      key: string;
    };

const effectiveVisibleCalls = computed(
  () => props.visibleCalls ?? props.trace.calls
);
const layout = computed(() =>
  calculateTimelineLayout(
    props.trace,
    props.timeMode,
    effectiveVisibleCalls.value
  )
);
const allGroups = computed(() =>
  groupCallsByTurn(props.trace, effectiveVisibleCalls.value).filter(
    (group) => group.calls.length > 0
  )
);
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

watch(
  () => allGroups.value.length,
  () => {
    if (activeSegmentIndex.value >= segments.value.length) {
      activeSegmentIndex.value = 0;
    }
  }
);

function layoutFor(callId: string): TimelineCallLayout {
  const found = layout.value.byCallId.get(callId);
  if (found) {
    return found;
  }
  const call = effectiveVisibleCalls.value.find(
    (candidate) => candidate.id === callId
  );
  if (!call) {
    throw new Error(`VISIBLE_CALL_LAYOUT_MISSING:${callId}`);
  }
  return {
    call,
    startOffsetMs: 0,
    leftPercent: 0,
    widthPercent: 0,
    stepIndex: 0,
    stepCount: 0,
    parallelGroupSize: 1,
    laneRow: 0,
    ttftRatioPercent: 0
  };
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

function toolCalls(group: TurnCallGroup): Call[] {
  return group.calls.filter((call) => call.type === 'tool');
}

function displayItems(group: TurnCallGroup): DisplayItem[] {
  if (props.foldMode !== 'tool-call') {
    return group.calls.map((call) => ({
      kind: 'call',
      key: call.id,
      call
    }));
  }

  const firstToolIndex = group.calls.findIndex(
    (call) => call.type === 'tool'
  );
  const toolGroupFolded = isToolGroupFolded(group.id);
  const items: DisplayItem[] = [];

  group.calls.forEach((call, index) => {
    if (index === firstToolIndex) {
      items.push({
        kind: 'tool-summary',
        key: `${group.id}-tool-summary`
      });
    }
    if (call.type === 'model' || !toolGroupFolded) {
      items.push({
        kind: 'call',
        key: call.id,
        call
      });
    }
  });

  return items;
}

function isTurnFolded(group: TurnCallGroup): boolean {
  return (
    props.foldMode === 'turn' &&
    props.foldedTurnIds.includes(group.id)
  );
}

function isToolGroupFolded(turnId: string): boolean {
  return (
    props.foldMode === 'tool-call' &&
    props.collapsedToolTurnIds.includes(turnId)
  );
}

function selectedInFoldedContent(group: TurnCallGroup): boolean {
  if (!props.selectedCallId || !group.calls.some(
    (call) => call.id === props.selectedCallId
  )) {
    return false;
  }
  if (isTurnFolded(group)) {
    return true;
  }
  return (
    isToolGroupFolded(group.id) &&
    toolCalls(group).some((call) => call.id === props.selectedCallId)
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

defineExpose({
  locateSelected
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

.turn-timeline__zero {
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  padding: 2rem 1rem;
  color: #657286;
  text-align: center;
}

.turn-timeline__zero strong {
  color: #314156;
  font-size: 0.86rem;
}

.turn-timeline__zero span {
  font-size: 0.74rem;
}

.turn-timeline__zero button {
  padding: 0.4rem 0.6rem;
  border: 1px solid #b8c7da;
  border-radius: 0.45rem;
  background: #f8fafc;
  color: #315b91;
  font: inherit;
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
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
  padding: 0.55rem 0.8rem;
  border-top: 1px solid #dfe4eb;
  border-bottom: 1px solid #dfe4eb;
  background: #edf1f5;
}

.turn-group:first-child .turn-group__header {
  border-top: 0;
}

.turn-group__fold {
  display: flex;
  min-width: 0;
  flex: 1;
  gap: 0.6rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.18rem 0;
  border: 0;
  background: transparent;
  color: #2f4056;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.turn-group__fold > span:first-child,
.turn-group__static-title {
  display: grid;
  min-width: 0;
  gap: 0.12rem;
}

.turn-group__fold > span:last-child {
  color: #3e628e;
  font-size: 0.68rem;
  font-weight: 700;
}

.turn-group__eyebrow,
.turn-group__static-title h3 {
  margin: 0;
}

.turn-group__eyebrow {
  color: #6a778a;
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.turn-group__fold strong,
.turn-group__static-title h3 {
  color: #2d3c50;
  font-size: 0.83rem;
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

.turn-group__selected-hint {
  margin: 0;
  padding: 0.45rem 0.8rem;
  border-bottom: 1px solid #d7e0eb;
  background: #f5f8fc;
  color: #48617f;
  font-size: 0.7rem;
}

.tool-fold-summary {
  display: flex;
  width: 100%;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.62rem 0.75rem;
  border: 0;
  border-bottom: 1px solid #e2e7ed;
  background: #f7faf8;
  color: #2e5945;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.tool-fold-summary:hover,
.tool-fold-summary:focus-visible {
  background: #eff7f2;
}

.tool-fold-summary > span:first-child {
  display: grid;
  gap: 0.15rem;
}

.tool-fold-summary strong {
  font-size: 0.77rem;
}

.tool-fold-summary small {
  color: #68788b;
  font-size: 0.66rem;
}

.tool-fold-summary > span:last-child {
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
}

@media (max-width: 767px) {
  .turn-timeline {
    border-radius: 0.55rem;
  }

  .turn-group__header {
    position: relative;
    align-items: flex-start;
    flex-direction: column;
  }

}
</style>
