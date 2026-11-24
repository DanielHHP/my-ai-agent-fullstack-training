import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { SessionListItem, TraceListItem, Workspace } from '@pi-trace-visual/shared';
import { getSessions, getSessionTraces, getWorkspaces } from '../api/traces';

export const useCatalogStore = defineStore('catalog', () => {
  const status = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const workspaces = ref<Workspace[]>([]);
  const sessions = ref<SessionListItem[]>([]);
  const tracesBySession = ref<Record<string, TraceListItem[]>>({});
  const selectedSessionId = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function load(): Promise<void> {
    status.value = 'loading';
    error.value = null;

    try {
      workspaces.value = await getWorkspaces();
      sessions.value = await getSessions();
      status.value = 'ready';
    } catch {
      status.value = 'failed';
      error.value = '无法读取本地轨迹目录。';
    }
  }

  async function selectSession(sessionId: string): Promise<void> {
    selectedSessionId.value = sessionId;
    tracesBySession.value[sessionId] ??= await getSessionTraces(sessionId);
  }

  return {
    status,
    workspaces,
    sessions,
    tracesBySession,
    selectedSessionId,
    error,
    load,
    selectSession
  };
});
