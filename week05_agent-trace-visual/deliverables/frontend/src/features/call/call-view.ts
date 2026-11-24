import type {
  Call,
  CallStatus,
  CallType
} from '@pi-trace-visual/shared';

export type CallFilterPreset =
  | 'all'
  | 'model'
  | 'tool'
  | 'failed'
  | 'cancelled'
  | 'unknown'
  | 'custom';

export interface CallFilterState {
  types: CallType[];
  statuses: CallStatus[];
  query: string;
}

export interface ToolFoldSnapshot {
  callIds: string[];
  selectedCallId: string | null;
}

export function filterCalls(
  calls: Call[],
  filters: CallFilterState
): Call[] {
  const query = normalizeQuery(filters.query);
  return calls.filter((call) => {
    const typeMatches =
      filters.types.length === 0 || filters.types.includes(call.type);
    const statusMatches =
      filters.statuses.length === 0 ||
      filters.statuses.includes(call.status);
    return (
      typeMatches &&
      statusMatches &&
      (!query || searchableText(call).includes(query))
    );
  });
}

export function matchesCallQuery(call: Call, rawQuery: string): boolean {
  const query = normalizeQuery(rawQuery);
  return query.length === 0 || searchableText(call).includes(query);
}

export function filterPreset(
  types: CallType[],
  statuses: CallStatus[]
): CallFilterPreset {
  if (types.length === 0 && statuses.length === 0) {
    return 'all';
  }
  if (types.length === 1 && statuses.length === 0) {
    return types[0] ?? 'custom';
  }
  if (types.length === 0 && statuses.length === 1) {
    const status = statuses[0];
    return status === 'failed' ||
      status === 'cancelled' ||
      status === 'unknown'
      ? status
      : 'custom';
  }
  return 'custom';
}

export function filtersForPreset(
  preset: CallFilterPreset
): Pick<CallFilterState, 'types' | 'statuses'> {
  if (preset === 'model' || preset === 'tool') {
    return { types: [preset], statuses: [] };
  }
  if (
    preset === 'failed' ||
    preset === 'cancelled' ||
    preset === 'unknown'
  ) {
    return { types: [], statuses: [preset] };
  }
  return { types: [], statuses: [] };
}

export function hasActiveCallFilter(filters: CallFilterState): boolean {
  return (
    normalizeQuery(filters.query).length > 0 ||
    filters.types.length > 0 ||
    filters.statuses.length > 0
  );
}

export function resultScopeLabel(
  matchedCount: number,
  totalCount: number,
  active: boolean
): string {
  return active
    ? `局部结果 ${matchedCount} / 全部 ${totalCount}`
    : `全量结果 ${totalCount}`;
}

export function createToolFoldSnapshot(
  calls: Call[],
  selectedCallId: string | null
): ToolFoldSnapshot {
  const toolCallIds = calls
    .filter((call) => call.type === 'tool')
    .map((call) => call.id);
  return {
    callIds: toolCallIds,
    selectedCallId:
      selectedCallId && toolCallIds.includes(selectedCallId)
        ? selectedCallId
        : null
  };
}

function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

function searchableText(call: Call): string {
  const values = [
    call.name,
    call.inputSummary,
    call.outputSummary,
    call.errorSummary ?? ''
  ];

  if (call.type === 'model') {
    values.push(
      call.model.provider,
      call.model.model,
      call.model.stopReason,
      call.model.firstOutputType
    );
  } else {
    values.push(
      call.tool.toolName,
      call.tool.argumentsSummary,
      call.tool.resultSummary,
      call.tool.errorSummary ?? ''
    );
  }

  return values.join('\n').toLocaleLowerCase();
}
