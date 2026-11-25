<template>
  <AppShell
    v-model:nav-open="navigationOpen"
    v-model:detail-open="detailOpen"
  >
    <template #nav>
      <NavigationPanel
        :workspaces="catalogStore.workspaces"
        :sessions="catalogStore.sessions"
        :traces-by-session="catalogStore.tracesBySession"
        :selected-session-id="catalogStore.selectedSessionId"
        :selected-trace-id="selectedTraceId"
        :example-mode="isExampleRoute"
        :loading="catalogStore.status === 'loading'"
        :error="catalogStore.error"
        @retry="retryCatalog"
        @select-session="handleSelectSession"
        @select-trace="handleSelectTrace"
      />
    </template>

    <div class="trace-browser">
      <CatalogWarningBanner
        v-if="catalogWarnings.length > 0"
        :warnings="catalogWarnings"
      />

      <StatePanel
        v-if="pageState === 'loading'"
        state="loading"
        :title="isExampleRoute ? '正在加载默认示例' : '正在读取 Trace'"
        :message="
          isExampleRoute
            ? '正在加载内置脱敏轨迹，不会读取本地 Trace 目录。'
            : '正在读取工作区、Session 和 Trace 数据，并校验时间与调用关系。'
        "
      />

      <StatePanel
        v-else-if="pageState === 'failed'"
        state="failed"
        title="轨迹无法显示"
        :message="pageErrorMessage"
        :error-code="pageError?.code"
        @retry="retryPage"
      />

      <StatePanel
        v-else-if="pageState === 'empty'"
        state="empty"
        title="未发现可读取轨迹"
        message="本地目录中没有可显示的 Trace。可先查看示例入口，或启用 Pi 轨迹扩展后刷新。"
      />

      <template v-else-if="trace && summary">
        <header class="trace-browser__header">
          <div>
            <p class="trace-browser__eyebrow">
              {{ trace.session.name }}
            </p>
            <h1>{{ trace.turns.length }} 个 Turn 的轨迹回放</h1>
            <p class="trace-browser__subtitle">
              {{ formatDateTime(trace.startedAt) }} ·
              <code>{{ trace.traceId }}</code>
            </p>
          </div>
          <div class="trace-browser__badges">
            <span
              v-if="trace.isExample"
              class="trace-state trace-state--example"
              data-testid="example-badge"
            >
              示例数据
            </span>
            <span :class="`trace-state trace-state--${trace.status}`">
              {{ traceStatusLabel(trace.status) }}
            </span>
            <span
              :class="[
                'trace-state',
                trace.completeness === 'partial'
                  ? 'trace-state--partial'
                  : 'trace-state--complete'
              ]"
            >
              {{ trace.completeness === 'partial' ? '部分数据' : '完整数据' }}
            </span>
          </div>
        </header>

        <div
          v-if="pageState === 'partial'"
          class="partial-banner"
          role="status"
        >
          <strong>当前 Trace 为部分数据</strong>
          <span>
            缺失区间不会伪造调用或汇总。已捕获的 Turn 和调用仍可浏览。
          </span>
          <ul v-if="trace.warnings.length > 0">
            <li
              v-for="warning in trace.warnings"
              :key="warning.code"
            >
              {{ warning.message }}
            </li>
          </ul>
        </div>

        <TraceSummary :summary="summary" />

        <TraceToolbar
          :time-mode="viewStore.timeMode"
          :zoom="viewStore.zoom"
          :has-selection="Boolean(traceStore.selectedCallId)"
          @update:time-mode="viewStore.setTimeMode"
          @zoom-in="viewStore.zoomIn"
          @zoom-out="viewStore.zoomOut"
          @locate="locateSelectedCall"
        />

        <CallToolbar
          :query="viewStore.query"
          :types="viewStore.types"
          :statuses="viewStore.statuses"
          :fold-mode="viewStore.foldMode"
          :matched-count="visibleCalls.length"
          :total-count="trace.calls.length"
          @update-query="updateQuery"
          @update-filter="updateFilter"
          @update:fold-mode="updateFoldMode"
          @clear="clearCallFilters"
        />

        <TraceOverview
          :trace="trace"
          :calls="visibleCalls"
          :selected-call-id="traceStore.selectedCallId"
          :time-mode="viewStore.timeMode"
          @select-call="handleSelectCall"
        />

        <TurnTimeline
          ref="timelineRef"
          :trace="trace"
          :visible-calls="visibleCalls"
          :time-mode="viewStore.timeMode"
          :fold-mode="viewStore.foldMode"
          :folded-turn-ids="[...viewStore.foldedTurnIds]"
          :collapsed-tool-turn-ids="[...viewStore.collapsedToolTurnIds]"
          :zoom="viewStore.zoom"
          :selected-call-id="traceStore.selectedCallId"
          @select-call="handleSelectCall"
          @toggle-turn="viewStore.toggleTurnFold"
          @toggle-tool-group="toggleToolGroup"
          @clear-filter="clearCallFilters"
        />
      </template>
    </div>

    <template #detail>
      <CallDetailPanel
        :call="traceStore.selectedCall"
        :trace="traceStore.trace"
        :hidden-by-filter="selectionHiddenByFilter"
        :hidden-by-fold="selectionHiddenByFold"
      />
    </template>
  </AppShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { CatalogWarning, TraceStatus } from '@pi-trace-visual/shared';
import AppShell from '../../components/layout/AppShell.vue';
import StatePanel from '../../components/common/StatePanel.vue';
import CatalogWarningBanner from '../../components/common/CatalogWarningBanner.vue';
import NavigationPanel from '../../components/layout/NavigationPanel.vue';
import CallDetailPanel from '../call/CallDetailPanel.vue';
import CallToolbar from '../call/CallToolbar.vue';
import {
  filterCalls,
  hasActiveCallFilter,
  type CallFilterPreset
} from '../call/call-view';
import TraceSummary from './TraceSummary.vue';
import TraceToolbar from './TraceToolbar.vue';
import TraceOverview from './TraceOverview.vue';
import TurnTimeline from './TurnTimeline.vue';
import { useCatalogStore } from '../../stores/catalog';
import { useTraceStore } from '../../stores/trace';
import { useViewStore } from '../../stores/view';
import { deriveTraceSummary, formatDateTime } from './trace-data';
import { derivePageState } from './page-state';

const route = useRoute();
const router = useRouter();
const catalogStore = useCatalogStore();
const traceStore = useTraceStore();
const viewStore = useViewStore();

const navigationOpen = ref(false);
const detailOpen = ref(false);
const timelineRef = ref<InstanceType<typeof TurnTimeline> | null>(null);
let initialized = false;
let syncSequence = 0;

const selectedTraceId = computed(() => {
  const value = route.params.traceId;
  return typeof value === 'string' ? value : null;
});
const isExampleRoute = computed(() => route.meta.example === true);
const trace = computed(() => traceStore.trace);
const summary = computed(() =>
  trace.value ? deriveTraceSummary(trace.value) : null
);
const visibleCalls = computed(() =>
  trace.value
    ? filterCalls(trace.value.calls, {
        types: viewStore.types,
        statuses: viewStore.statuses,
        query: viewStore.query
      })
    : []
);
const selectionHiddenByFilter = computed(() => {
  if (!traceStore.selectedCallId || !trace.value) {
    return false;
  }
  return !visibleCalls.value.some(
    (call) => call.id === traceStore.selectedCallId
  );
});
const selectionHiddenByFold = computed(() => {
  const selected = traceStore.selectedCall;
  if (!selected) {
    return false;
  }
  if (
    viewStore.foldMode === 'turn' &&
    viewStore.foldedTurnIds.has(selected.turnId)
  ) {
    return true;
  }
  return (
    viewStore.foldMode === 'tool-call' &&
    selected.type === 'tool' &&
    viewStore.collapsedToolTurnIds.has(selected.turnId)
  );
});
const catalogWarnings = computed<CatalogWarning[]>(() => {
  const byKey = new Map<string, CatalogWarning>();
  for (const warning of [
    ...catalogStore.catalogWarnings,
    ...traceStore.catalogWarnings
  ]) {
    byKey.set(`${warning.code}:${warning.file}`, warning);
  }
  return [...byKey.values()];
});
const selectedTraceListCount = computed(() => {
  if (!catalogStore.selectedSessionId) {
    return 0;
  }
  return (
    catalogStore.tracesBySession[catalogStore.selectedSessionId]?.length ?? 0
  );
});
const pageState = computed(() =>
  derivePageState({
    catalogStatus: catalogStore.status,
    sessionCount: catalogStore.sessions.length,
    traceListStatus: catalogStore.traceListStatus,
    traceListCount: selectedTraceListCount.value,
    traceStatus: traceStore.status,
    trace: trace.value,
    isExampleRoute: isExampleRoute.value
  })
);
const pageError = computed(
  () =>
    catalogStore.error ??
    catalogStore.traceListError ??
    traceStore.error
);
const pageErrorMessage = computed(
  () =>
    pageError.value?.message ??
    '轨迹服务返回了不可恢复错误，请检查本地数据目录后重试。'
);

onMounted(async () => {
  if (!isExampleRoute.value) {
    await catalogStore.load();
  }
  initialized = true;
  await syncFromRoute();
});

watch(
  () => [route.params.traceId, route.meta.example] as const,
  async () => {
    if (initialized) {
      await syncFromRoute();
    }
  }
);

async function syncFromRoute(): Promise<void> {
  const sequence = ++syncSequence;
  navigationOpen.value = false;
  detailOpen.value = false;
  viewStore.resetForTrace();

  if (isExampleRoute.value) {
    await traceStore.loadExample();
    return;
  }
  if (catalogStore.status === 'idle') {
    await catalogStore.load();
  }

  if (selectedTraceId.value) {
    await loadTrace(selectedTraceId.value, sequence);
    return;
  }

  const firstSession = catalogStore.sessions[0];
  if (!firstSession) {
    traceStore.reset();
    return;
  }

  await catalogStore.selectSession(firstSession.id);
  if (sequence !== syncSequence) {
    return;
  }
  const firstTrace = catalogStore.tracesBySession[firstSession.id]?.[0];
  if (!firstTrace) {
    traceStore.reset();
    return;
  }
  await router.replace({
    name: 'trace-browser',
    params: {
      traceId: firstTrace.traceId
    }
  });
}

async function loadTrace(traceId: string, sequence: number): Promise<void> {
  const nextTrace = await traceStore.load(traceId);
  if (sequence !== syncSequence || !nextTrace) {
    return;
  }

  catalogStore.selectedSessionId = nextTrace.session.id;
  await catalogStore.selectSession(nextTrace.session.id);
  if (sequence !== syncSequence) {
    return;
  }
  if (traceStore.trace?.traceId !== traceId) {
    await router.replace({
      name: 'trace-browser',
      params: {
        traceId: traceStore.trace?.traceId ?? ''
      }
    });
  }
  syncFoldMode();
}

async function handleSelectSession(sessionId: string): Promise<void> {
  const sequence = ++syncSequence;
  navigationOpen.value = false;
  detailOpen.value = false;
  await catalogStore.selectSession(sessionId);
  if (sequence !== syncSequence) {
    return;
  }
  const firstTrace = catalogStore.tracesBySession[sessionId]?.[0];
  if (!firstTrace) {
    traceStore.reset();
    await router.push({ name: 'trace-browser' });
    return;
  }
  await router.push({
    name: 'trace-browser',
    params: {
      traceId: firstTrace.traceId
    }
  });
}

async function handleSelectTrace(traceId: string): Promise<void> {
  navigationOpen.value = false;
  if (traceId === selectedTraceId.value) {
    return;
  }
  await router.push({
    name: 'trace-browser',
    params: {
      traceId
    }
  });
}

function handleSelectCall(callId: string): void {
  traceStore.selectCall(callId);
  detailOpen.value = true;
}

function updateQuery(query: string): void {
  viewStore.query = query;
  syncResultScope();
}

function updateFilter(preset: CallFilterPreset): void {
  viewStore.setFilterPreset(preset);
  syncResultScope();
}

function clearCallFilters(): void {
  viewStore.resetFilters();
}

function updateFoldMode(mode: 'turn' | 'tool-call'): void {
  if (viewStore.foldMode === mode) {
    return;
  }
  viewStore.setFoldMode(mode);
  syncFoldMode();
}

function syncFoldMode(): void {
  if (viewStore.foldMode === 'tool-call' && trace.value) {
    viewStore.collapseAllToolGroups(
      trace.value,
      traceStore.selectedCallId
    );
  } else {
    viewStore.clearToolGroupFolds();
  }
  syncResultScope();
}

function toggleToolGroup(turnId: string): void {
  if (viewStore.collapsedToolTurnIds.has(turnId)) {
    const snapshot = viewStore.expandToolGroup(turnId);
    if (
      snapshot?.selectedCallId &&
      trace.value?.calls.some(
        (call) => call.id === snapshot.selectedCallId
      )
    ) {
      traceStore.selectCall(snapshot.selectedCallId);
      detailOpen.value = true;
    }
    return;
  }

  const turnCalls = visibleCalls.value.filter(
    (call) => call.turnId === turnId && call.type === 'tool'
  );
  viewStore.collapseToolGroup(
    turnId,
    turnCalls,
    traceStore.selectedCallId
  );
}

function syncResultScope(): void {
  const active = hasActiveCallFilter({
    types: viewStore.types,
    statuses: viewStore.statuses,
    query: viewStore.query
  });
  viewStore.isPartialResult =
    active &&
    visibleCalls.value.length !== (trace.value?.calls.length ?? 0);
  viewStore.zeroResult =
    active && visibleCalls.value.length === 0;
}

function locateSelectedCall(): void {
  void timelineRef.value?.locateSelected();
}

async function retryCatalog(): Promise<void> {
  await catalogStore.load();
  await syncFromRoute();
}

async function retryPage(): Promise<void> {
  if (isExampleRoute.value) {
    await syncFromRoute();
    return;
  }
  if (catalogStore.status === 'failed') {
    await retryCatalog();
    return;
  }
  if (catalogStore.selectedSessionId) {
    await catalogStore.selectSession(catalogStore.selectedSessionId, true);
  }
  await syncFromRoute();
}

function traceStatusLabel(status: TraceStatus): string {
  return {
    completed: '已完成',
    cancelled: '已取消',
    failed: '失败',
    unknown: '未知'
  }[status];
}
</script>

<style scoped>
.trace-browser {
  display: grid;
  gap: 0.85rem;
  align-content: start;
  min-width: 0;
  min-height: 100%;
  padding: 1rem;
}

.trace-browser > * {
  min-width: 0;
}

.trace-browser__header {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  justify-content: space-between;
}

.trace-browser__eyebrow,
.trace-browser__header h1,
.trace-browser__subtitle {
  margin: 0;
}

.trace-browser__eyebrow {
  margin-bottom: 0.3rem;
  color: #61718a;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.trace-browser__header h1 {
  color: #17243a;
  font-size: clamp(1.25rem, 2.4vw, 1.8rem);
  letter-spacing: -0.025em;
}

.trace-browser__subtitle {
  margin-top: 0.42rem;
  color: #748095;
  font-size: 0.74rem;
}

.trace-browser__subtitle code {
  color: #52647d;
  font-size: 0.7rem;
}

.trace-browser__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  justify-content: flex-end;
}

.trace-state {
  padding: 0.28rem 0.5rem;
  border-radius: 999px;
  background: #e6f1eb;
  color: #246848;
  font-size: 0.7rem;
  font-weight: 700;
}

.trace-state--failed {
  background: #fbe5e5;
  color: #982c2c;
}

.trace-state--cancelled {
  background: #f8eedb;
  color: #855a1b;
}

.trace-state--unknown,
.trace-state--partial {
  background: #f7e9cc;
  color: #815719;
}

.trace-state--complete {
  background: #e4efe8;
  color: #286749;
}

.trace-state--example {
  border: 1px solid #adc6e9;
  background: #edf4ff;
  color: #24508d;
}

.partial-banner {
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid #e2c78f;
  border-radius: 0.7rem;
  background: #fff9ec;
  color: #74521a;
  font-size: 0.78rem;
  line-height: 1.5;
}

.partial-banner ul {
  margin: 0.25rem 0 0;
  padding-left: 1.1rem;
}

@media (max-width: 767px) {
  .trace-browser {
    padding: 0.7rem;
  }

  .trace-browser__header {
    flex-direction: column;
  }

  .trace-browser__badges {
    justify-content: flex-start;
  }
}
</style>
