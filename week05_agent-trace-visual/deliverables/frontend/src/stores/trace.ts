import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Call, CatalogWarning, TraceView } from '@pi-trace-visual/shared';
import { getExampleTrace, getTrace } from '../api/traces';
import { toApiError, type ApiErrorInfo } from '../api/client';

export const useTraceStore = defineStore('trace', () => {
  const status = ref<
    'idle' | 'loading' | 'ready' | 'partial' | 'failed' | 'empty'
  >('idle');
  const trace = ref<TraceView | null>(null);
  const selectedCallId = ref<string | null>(null);
  const rawCallId = ref<string | null>(null);
  const catalogWarnings = ref<CatalogWarning[]>([]);
  const error = ref<ApiErrorInfo | null>(null);
  let requestSequence = 0;

  const selectedCall = computed<Call | null>(
    () => trace.value?.calls.find((call) => call.id === selectedCallId.value) ?? null
  );

  async function load(traceId: string): Promise<TraceView | null> {
    const sequence = ++requestSequence;
    status.value = 'loading';
    error.value = null;
    selectedCallId.value = null;
    rawCallId.value = null;
    catalogWarnings.value = [];

    try {
      const result = await getTrace(traceId);
      if (sequence !== requestSequence) {
        return null;
      }
      const nextTrace = result.trace;
      trace.value = nextTrace;
      catalogWarnings.value = result.catalogWarnings;
      status.value =
        nextTrace.completeness === 'partial' ? 'partial' : 'ready';
      return nextTrace;
    } catch (loadError: unknown) {
      if (sequence !== requestSequence) {
        return null;
      }
      trace.value = null;
      status.value = 'failed';
      error.value = toApiError(
        loadError,
        'TRACE_NOT_FOUND',
        '轨迹加载失败。'
      );
      return null;
    }
  }

  async function loadExample(): Promise<TraceView | null> {
    const sequence = ++requestSequence;
    status.value = 'loading';
    error.value = null;
    selectedCallId.value = null;
    rawCallId.value = null;
    catalogWarnings.value = [];

    try {
      const nextTrace = await getExampleTrace();
      if (sequence !== requestSequence) {
        return null;
      }
      trace.value = nextTrace;
      status.value =
        nextTrace.completeness === 'partial' ? 'partial' : 'ready';
      return nextTrace;
    } catch (loadError: unknown) {
      if (sequence !== requestSequence) {
        return null;
      }
      trace.value = null;
      status.value = 'failed';
      error.value = toApiError(
        loadError,
        'EXAMPLE_LOAD_FAILED',
        '默认示例加载失败。'
      );
      return null;
    }
  }

  function reset(): void {
    requestSequence += 1;
    status.value = 'idle';
    trace.value = null;
    selectedCallId.value = null;
    rawCallId.value = null;
    catalogWarnings.value = [];
    error.value = null;
  }

  function selectCall(callId: string | null): void {
    selectedCallId.value = callId;
  }

  function setRawExpanded(callId: string | null): void {
    rawCallId.value = callId;
  }

  return {
    status,
    trace,
    selectedCallId,
    selectedCall,
    rawCallId,
    catalogWarnings,
    error,
    load,
    loadExample,
    reset,
    selectCall,
    setRawExpanded
  };
});
