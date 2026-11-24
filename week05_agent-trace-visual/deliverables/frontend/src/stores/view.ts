import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { CallStatus, CallType } from '@pi-trace-visual/shared';

export type TimeMode = 'duration' | 'equal-step';
export type FoldMode = 'turn' | 'tool-call';

export const useViewStore = defineStore('view', () => {
  const timeMode = ref<TimeMode>('duration');
  const foldMode = ref<FoldMode>('turn');
  const foldedTurnIds = ref(new Set<string>());
  const foldedToolGroups = ref(new Map<string, string[]>());
  const types = ref<CallType[]>([]);
  const statuses = ref<CallStatus[]>([]);
  const query = ref('');
  const isPartialResult = ref(false);
  const zeroResult = ref(false);

  function setTimeMode(mode: TimeMode): void {
    timeMode.value = mode;
  }

  function setFoldMode(mode: FoldMode): void {
    foldMode.value = mode;
  }

  function resetFilters(): void {
    types.value = [];
    statuses.value = [];
    query.value = '';
    isPartialResult.value = false;
    zeroResult.value = false;
  }

  return {
    timeMode,
    foldMode,
    foldedTurnIds,
    foldedToolGroups,
    types,
    statuses,
    query,
    isPartialResult,
    zeroResult,
    setTimeMode,
    setFoldMode,
    resetFilters
  };
});
