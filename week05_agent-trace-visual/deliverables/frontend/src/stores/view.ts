import { defineStore } from 'pinia';
import { ref } from 'vue';
import type {
  Call,
  CallStatus,
  CallType,
  TraceView
} from '@pi-trace-visual/shared';
import {
  createToolFoldSnapshot,
  filtersForPreset,
  type CallFilterPreset,
  type ToolFoldSnapshot
} from '../features/call/call-view';

export type TimeMode = 'duration' | 'equal-step';
export type FoldMode = 'turn' | 'tool-call';

export const useViewStore = defineStore('view', () => {
  const timeMode = ref<TimeMode>('duration');
  const foldMode = ref<FoldMode>('turn');
  const foldedTurnIds = ref(new Set<string>());
  const collapsedToolTurnIds = ref(new Set<string>());
  const toolFoldSnapshots = ref(new Map<string, ToolFoldSnapshot>());
  const types = ref<CallType[]>([]);
  const statuses = ref<CallStatus[]>([]);
  const query = ref('');
  const isPartialResult = ref(false);
  const zeroResult = ref(false);
  const zoom = ref(1);

  function setTimeMode(mode: TimeMode): void {
    timeMode.value = mode;
  }

  function setFoldMode(mode: FoldMode): void {
    foldMode.value = mode;
  }

  function toggleTurnFold(turnId: string): void {
    const next = new Set(foldedTurnIds.value);
    if (next.has(turnId)) {
      next.delete(turnId);
    } else {
      next.add(turnId);
    }
    foldedTurnIds.value = next;
  }

  function collapseAllToolGroups(
    trace: TraceView,
    selectedCallId: string | null
  ): void {
    const nextCollapsed = new Set<string>();
    const nextSnapshots = new Map<string, ToolFoldSnapshot>();

    for (const turn of trace.turns) {
      const turnCalls = trace.calls.filter((call) => call.turnId === turn.id);
      if (turnCalls.some((call) => call.type === 'tool')) {
        nextCollapsed.add(turn.id);
        nextSnapshots.set(
          turn.id,
          createToolFoldSnapshot(turnCalls, selectedCallId)
        );
      }
    }

    const unknownCalls = trace.calls.filter(
      (call) => !trace.turns.some((turn) => turn.id === call.turnId)
    );
    if (unknownCalls.some((call) => call.type === 'tool')) {
      nextCollapsed.add('__unknown-turn__');
      nextSnapshots.set(
        '__unknown-turn__',
        createToolFoldSnapshot(unknownCalls, selectedCallId)
      );
    }

    collapsedToolTurnIds.value = nextCollapsed;
    toolFoldSnapshots.value = nextSnapshots;
  }

  function collapseToolGroup(
    turnId: string,
    calls: Call[],
    selectedCallId: string | null
  ): void {
    const nextCollapsed = new Set(collapsedToolTurnIds.value);
    nextCollapsed.add(turnId);
    collapsedToolTurnIds.value = nextCollapsed;

    const nextSnapshots = new Map(toolFoldSnapshots.value);
    nextSnapshots.set(
      turnId,
      createToolFoldSnapshot(calls, selectedCallId)
    );
    toolFoldSnapshots.value = nextSnapshots;
  }

  function expandToolGroup(turnId: string): ToolFoldSnapshot | null {
    const nextCollapsed = new Set(collapsedToolTurnIds.value);
    nextCollapsed.delete(turnId);
    collapsedToolTurnIds.value = nextCollapsed;
    return toolFoldSnapshots.value.get(turnId) ?? null;
  }

  function clearFoldState(): void {
    foldedTurnIds.value = new Set();
    collapsedToolTurnIds.value = new Set();
    toolFoldSnapshots.value = new Map();
  }

  function clearToolGroupFolds(): void {
    collapsedToolTurnIds.value = new Set();
    toolFoldSnapshots.value = new Map();
  }

  function setFilterPreset(preset: CallFilterPreset): void {
    const next = filtersForPreset(preset);
    types.value = next.types;
    statuses.value = next.statuses;
  }

  function resetFilters(): void {
    types.value = [];
    statuses.value = [];
    query.value = '';
    isPartialResult.value = false;
    zeroResult.value = false;
  }

  function resetForTrace(): void {
    resetFilters();
    clearFoldState();
  }

  function setZoom(nextZoom: number): void {
    zoom.value = Math.min(4, Math.max(1, Math.round(nextZoom * 2) / 2));
  }

  function zoomIn(): void {
    setZoom(zoom.value + 0.5);
  }

  function zoomOut(): void {
    setZoom(zoom.value - 0.5);
  }

  return {
    timeMode,
    foldMode,
    foldedTurnIds,
    collapsedToolTurnIds,
    toolFoldSnapshots,
    types,
    statuses,
    query,
    isPartialResult,
    zeroResult,
    zoom,
    setTimeMode,
    setFoldMode,
    toggleTurnFold,
    collapseAllToolGroups,
    collapseToolGroup,
    expandToolGroup,
    clearFoldState,
    clearToolGroupFolds,
    setFilterPreset,
    resetFilters,
    resetForTrace,
    setZoom,
    zoomIn,
    zoomOut
  };
});
