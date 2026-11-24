import type {
  CatalogWarning,
  SessionListItem,
  TraceListItem,
  TraceView,
  Workspace
} from '@pi-trace-visual/shared';
import { apiClient, type ApiEnvelope } from './client';

export interface CatalogItemsResult<T> {
  items: T[];
  catalogWarnings: CatalogWarning[];
}

export interface CatalogTraceResult {
  trace: TraceView;
  catalogWarnings: CatalogWarning[];
}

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

export async function getSessions(
  workspaceId = 'local'
): Promise<CatalogItemsResult<SessionListItem>> {
  const response = await apiClient.get<ApiEnvelope<{ items: SessionListItem[] }>>(
    '/sessions',
    {
      params: {
        workspaceId
      }
    }
  );
  return {
    items: response.data.data.items,
    catalogWarnings: extractCatalogWarnings(response.data.meta?.catalogWarnings)
  };
}

export async function getSessionTraces(
  sessionId: string
): Promise<CatalogItemsResult<TraceListItem>> {
  const response = await apiClient.get<ApiEnvelope<{ items: TraceListItem[] }>>(
    `/sessions/${encodeURIComponent(sessionId)}/traces`
  );
  return {
    items: response.data.data.items,
    catalogWarnings: extractCatalogWarnings(response.data.meta?.catalogWarnings)
  };
}

export async function getTrace(traceId: string): Promise<CatalogTraceResult> {
  const response = await apiClient.get<ApiEnvelope<TraceView>>(
    `/traces/${encodeURIComponent(traceId)}`
  );
  return {
    trace: response.data.data,
    catalogWarnings: extractCatalogWarnings(response.data.meta?.catalogWarnings)
  };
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

export function extractCatalogWarnings(value: unknown): CatalogWarning[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isCatalogWarning);
}

function isCatalogWarning(value: unknown): value is CatalogWarning {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    typeof value.code === 'string' &&
    value.code.length > 0 &&
    'file' in value &&
    typeof value.file === 'string' &&
    value.file.length > 0 &&
    'message' in value &&
    typeof value.message === 'string' &&
    value.message.length > 0
  );
}
