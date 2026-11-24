import { defineStore } from 'pinia';
import { ref } from 'vue';
import type {
  CatalogWarning,
  SessionListItem,
  TraceListItem,
  Workspace
} from '@pi-trace-visual/shared';
import { getSessions, getSessionTraces, getWorkspaces } from '../api/traces';
import { toApiError, type ApiErrorInfo } from '../api/client';

export const useCatalogStore = defineStore('catalog', () => {
  const status = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const traceListStatus = ref<'idle' | 'loading' | 'ready' | 'failed'>(
    'idle'
  );
  const workspaces = ref<Workspace[]>([]);
  const sessions = ref<SessionListItem[]>([]);
  const tracesBySession = ref<Record<string, TraceListItem[]>>({});
  const catalogWarnings = ref<CatalogWarning[]>([]);
  const selectedSessionId = ref<string | null>(null);
  const error = ref<ApiErrorInfo | null>(null);
  const traceListError = ref<ApiErrorInfo | null>(null);

  async function load(workspaceId = 'local'): Promise<void> {
    status.value = 'loading';
    error.value = null;
    catalogWarnings.value = [];

    try {
      workspaces.value = await getWorkspaces();
      const sessionResult = await getSessions(workspaceId);
      sessions.value = sessionResult.items;
      mergeWarnings(sessionResult.catalogWarnings);
      if (
        selectedSessionId.value &&
        !sessions.value.some(
          (session) => session.id === selectedSessionId.value
        )
      ) {
        selectedSessionId.value = null;
      }
      status.value = 'ready';
    } catch (loadError: unknown) {
      status.value = 'failed';
      error.value = toApiError(
        loadError,
        'DATA_SOURCE_UNAVAILABLE',
        '无法读取本地轨迹目录。'
      );
    }
  }

  async function selectSession(
    sessionId: string,
    force = false
  ): Promise<void> {
    selectedSessionId.value = sessionId;
    if (!force && tracesBySession.value[sessionId]) {
      traceListStatus.value = 'ready';
      traceListError.value = null;
      return;
    }

    traceListStatus.value = 'loading';
    traceListError.value = null;
    try {
      const traceResult = await getSessionTraces(sessionId);
      tracesBySession.value[sessionId] = traceResult.items;
      mergeWarnings(traceResult.catalogWarnings);
      if (selectedSessionId.value === sessionId) {
        traceListStatus.value = 'ready';
      }
    } catch (loadError: unknown) {
      if (selectedSessionId.value === sessionId) {
        traceListStatus.value = 'failed';
        traceListError.value = toApiError(
          loadError,
          'SESSION_NOT_FOUND',
          'Session 下的 Trace 列表加载失败。'
        );
      }
    }
  }

  function mergeWarnings(warnings: CatalogWarning[]): void {
    const byKey = new Map(
      catalogWarnings.value.map((warning) => [
        warningKey(warning),
        warning
      ])
    );
    for (const warning of warnings) {
      byKey.set(warningKey(warning), warning);
    }
    catalogWarnings.value = [...byKey.values()];
  }

  function warningKey(warning: CatalogWarning): string {
    return `${warning.code}:${warning.file}`;
  }

  return {
    status,
    traceListStatus,
    workspaces,
    sessions,
    tracesBySession,
    catalogWarnings,
    selectedSessionId,
    error,
    traceListError,
    load,
    selectSession
  };
});
