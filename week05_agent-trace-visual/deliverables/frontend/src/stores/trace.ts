import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Call, TraceView } from '@pi-trace-visual/shared';
import { getTrace } from '../api/traces';

export const useTraceStore = defineStore('trace', () => {
  const status = ref<
    'idle' | 'loading' | 'ready' | 'partial' | 'failed' | 'empty'
  >('idle');
  const trace = ref<TraceView | null>(null);
  const selectedCallId = ref<string | null>(null);
  const rawCallId = ref<string | null>(null);
  const error = ref<string | null>(null);

  const selectedCall = computed<Call | null>(
    () => trace.value?.calls.find((call) => call.id === selectedCallId.value) ?? null
  );

  async function load(traceId: string): Promise<void> {
    status.value = 'loading';
    error.value = null;

    try {
      const nextTrace = await getTrace(traceId);
      trace.value = nextTrace;
      status.value =
        nextTrace.completeness === 'partial' ? 'partial' : 'ready';
    } catch {
      trace.value = null;
      status.value = 'failed';
      error.value = '轨迹加载失败。';
    }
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
    error,
    load,
    selectCall,
    setRawExpanded
  };
});
