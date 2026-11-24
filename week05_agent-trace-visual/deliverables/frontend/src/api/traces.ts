import type {
  SessionListItem,
  TraceListItem,
  TraceView,
  Workspace
} from '@pi-trace-visual/shared';
import { apiClient, type ApiEnvelope } from './client';

export interface RawPayloadResponse {
  callId: string;
  contentType: string;
  content: unknown;
  truncated: boolean;
  redactedFields: string[];
}

export async function getWorkspaces(): Promise<Workspace[]> {
  const response = await apiClient.get<ApiEnvelope<{ items: Workspace[] }>>(
    '/workspaces'
  );
  return response.data.data.items;
}

export async function getSessions(): Promise<SessionListItem[]> {
  const response = await apiClient.get<ApiEnvelope<{ items: SessionListItem[] }>>(
    '/sessions'
  );
  return response.data.data.items;
}

export async function getSessionTraces(
  sessionId: string
): Promise<TraceListItem[]> {
  const response = await apiClient.get<ApiEnvelope<{ items: TraceListItem[] }>>(
    `/sessions/${encodeURIComponent(sessionId)}/traces`
  );
  return response.data.data.items;
}

export async function getTrace(traceId: string): Promise<TraceView> {
  const response = await apiClient.get<ApiEnvelope<TraceView>>(
    `/traces/${encodeURIComponent(traceId)}`
  );
  return response.data.data;
}

export async function getExampleTrace(): Promise<TraceView> {
  const response = await apiClient.get<ApiEnvelope<TraceView>>('/examples/default');
  return response.data.data;
}

export async function getCallRaw(
  traceId: string,
  callId: string
): Promise<RawPayloadResponse> {
  const response = await apiClient.get<ApiEnvelope<RawPayloadResponse>>(
    `/traces/${encodeURIComponent(traceId)}/calls/${encodeURIComponent(callId)}/raw`
  );
  return response.data.data;
}
