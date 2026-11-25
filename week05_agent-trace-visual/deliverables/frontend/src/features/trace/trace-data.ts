import type {
  Call,
  TraceSummary,
  TraceView,
  Turn
} from '@pi-trace-visual/shared';
import type { TimeMode } from '../../stores/view';

export interface TraceBounds {
  startMs: number;
  endMs: number;
  durationMs: number;
}

export interface TurnCallGroup {
  id: string;
  turn: Turn | null;
  label: string;
  calls: Call[];
  continuation: number;
  totalParts: number;
}

export interface TimelineCallLayout {
  call: Call;
  startOffsetMs: number;
  leftPercent: number;
  widthPercent: number;
  stepIndex: number;
  stepCount: number;
  parallelGroupSize: number;
  laneRow: number;
  ttftRatioPercent: number;
}

export interface TimelineLayout {
  bounds: TraceBounds;
  calls: TimelineCallLayout[];
  stepCount: number;
  byCallId: Map<string, TimelineCallLayout>;
}

export interface OverviewBucket {
  startRatio: number;
  endRatio: number;
  callCount: number;
  modelCount: number;
  toolCount: number;
  errorCount: number;
}

export const FULL_RENDER_CALL_LIMIT = 800;
export const SEGMENT_CALL_LIMIT = 400;
export const OVERVIEW_BUCKET_COUNT = 24;

function parseTimestamp(value: string): number | null {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function callEndMs(call: Call): number | null {
  const startedAt = parseTimestamp(call.startedAt);
  if (startedAt === null) {
    return null;
  }
  return startedAt + (call.durationMs ?? 0);
}

export function getTraceBounds(trace: TraceView): TraceBounds {
  const startedAt = parseTimestamp(trace.startedAt);
  const startMs = startedAt ?? 0;
  const endedAt = trace.endedAt ? parseTimestamp(trace.endedAt) : null;
  const latestCallEnd = trace.calls.reduce((latest, call) => {
    const ended = callEndMs(call);
    return ended === null ? latest : Math.max(latest, ended);
  }, startMs);
  const summaryEnd =
    typeof trace.summary.totalDurationMs === 'number'
      ? startMs + trace.summary.totalDurationMs
      : startMs;
  const endMs = Math.max(endedAt ?? startMs, latestCallEnd, summaryEnd);
  return {
    startMs,
    endMs,
    durationMs: Math.max(1, endMs - startMs)
  };
}

export function deriveTraceSummary(trace: TraceView): TraceSummary {
  const modelCalls = trace.calls.filter((call) => call.type === 'model');
  const toolCallCount = trace.calls.length - modelCalls.length;
  const models = new Map<
    string,
    {
      count: number;
      durationMs: number;
      firstStartedAt: number;
    }
  >();

  for (const call of modelCalls) {
    const modelName = call.model.model;
    const aggregate = models.get(modelName) ?? {
      count: 0,
      durationMs: 0,
      firstStartedAt: Number.POSITIVE_INFINITY
    };
    aggregate.count += 1;
    aggregate.durationMs += call.model.generationMs;
    aggregate.firstStartedAt = Math.min(
      aggregate.firstStartedAt,
      parseTimestamp(call.startedAt) ?? Number.POSITIVE_INFINITY
    );
    models.set(modelName, aggregate);
  }

  const mainModel =
    [...models.entries()].sort((left, right) => {
      if (right[1].count !== left[1].count) {
        return right[1].count - left[1].count;
      }
      if (right[1].durationMs !== left[1].durationMs) {
        return right[1].durationMs - left[1].durationMs;
      }
      return left[1].firstStartedAt - right[1].firstStartedAt;
    })[0]?.[0] ?? null;

  const bounds = getTraceBounds(trace);
  const startedAt = parseTimestamp(trace.startedAt);
  const endedAt = trace.endedAt ? parseTimestamp(trace.endedAt) : null;
  const derivedDuration =
    startedAt !== null && endedAt !== null
      ? Math.max(0, endedAt - startedAt)
      : Math.max(0, bounds.endMs - bounds.startMs);

  return {
    totalDurationMs: derivedDuration,
    turnCount: trace.turns.length,
    callCount: trace.calls.length,
    modelCallCount: modelCalls.length,
    toolCallCount,
    errorCount: trace.calls.filter((call) => call.status === 'failed').length,
    mainModel
  };
}

export function groupCallsByTurn(
  trace: TraceView,
  calls: Call[] = trace.calls
): TurnCallGroup[] {
  const byTurnId = new Map<string, Call[]>();
  const turnIds = new Set(trace.turns.map((turn) => turn.id));

  for (const call of calls) {
    const calls = byTurnId.get(call.turnId) ?? [];
    calls.push(call);
    byTurnId.set(call.turnId, calls);
  }

  const groups: TurnCallGroup[] = [...trace.turns]
    .sort((left, right) => left.index - right.index)
    .map((turn) => ({
      id: turn.id,
      turn,
      label: `Turn ${turn.index}`,
      calls: sortCalls(byTurnId.get(turn.id) ?? []),
      continuation: 1,
      totalParts: 1
    }));

  const unknownCalls = calls.filter((call) => !turnIds.has(call.turnId));
  if (unknownCalls.length > 0) {
    groups.push({
      id: '__unknown-turn__',
      turn: null,
      label: '未归属 Turn',
      calls: sortCalls(unknownCalls),
      continuation: 1,
      totalParts: 1
    });
  }

  return groups;
}

export function calculateTimelineLayout(
  trace: TraceView,
  mode: TimeMode,
  callsToLayout: Call[] = trace.calls
): TimelineLayout {
  const bounds = getTraceBounds(trace);
  const sortedCalls = sortCalls(callsToLayout);
  const overlapByCallId = new Map<string, { index: number; size: number }>();
  let overlapIndex = -1;
  let groupStart = Number.NEGATIVE_INFINITY;
  let groupEnd = Number.NEGATIVE_INFINITY;
  let groupCallIds: string[] = [];

  const finishGroup = (): void => {
    if (overlapIndex < 0) {
      return;
    }
    for (const callId of groupCallIds) {
      overlapByCallId.set(callId, {
        index: overlapIndex,
        size: groupCallIds.length
      });
    }
  };

  for (const call of sortedCalls) {
    const startMs = parseTimestamp(call.startedAt) ?? bounds.startMs;
    const endMs = startMs + (call.durationMs ?? 0);
    const startsInCurrentGroup =
      startMs < groupEnd || startMs === groupStart;

    if (overlapIndex < 0 || !startsInCurrentGroup) {
      finishGroup();
      overlapIndex += 1;
      groupStart = startMs;
      groupEnd = endMs;
      groupCallIds = [call.id];
    } else {
      groupEnd = Math.max(groupEnd, endMs);
      groupCallIds.push(call.id);
    }
  }
  finishGroup();

  const laneRowByCallId = new Map<string, number>();
  const laneEnds = new Map<string, number[]>();
  for (const call of sortedCalls) {
    const laneKey = `${call.turnId}:${call.type}`;
    const ends = laneEnds.get(laneKey) ?? [];
    const startMs = parseTimestamp(call.startedAt) ?? bounds.startMs;
    const endMs = startMs + Math.max(1, call.durationMs ?? 0);
    let row = ends.findIndex((laneEnd) => laneEnd <= startMs);
    if (row < 0) {
      row = ends.length;
    }
    ends[row] = endMs;
    laneEnds.set(laneKey, ends);
    laneRowByCallId.set(call.id, row);
  }

  const stepCount =
    mode === 'equal-step'
      ? Math.max(
          1,
          new Set([...overlapByCallId.values()].map((step) => step.index)).size
        )
      : 0;

  const calls = sortedCalls.map((call) => {
    const startMs = parseTimestamp(call.startedAt) ?? bounds.startMs;
    const startOffsetMs = Math.max(0, startMs - bounds.startMs);
    const durationMs = Math.max(0, call.durationMs ?? 0);
    const step = overlapByCallId.get(call.id);
    const laneRow = laneRowByCallId.get(call.id) ?? 0;
    const ttftRatioPercent =
      call.type === 'model' &&
      call.model.ttftMs !== null &&
      call.model.generationMs > 0
        ? Math.min(
            100,
            Math.max(0, call.model.ttftMs / call.model.generationMs * 100)
          )
        : 0;

    if (mode === 'equal-step') {
      return {
        call,
        startOffsetMs,
        leftPercent: (step?.index ?? 0) / Math.max(1, stepCount) * 100,
        widthPercent: 100 / Math.max(1, stepCount),
        stepIndex: step?.index ?? 0,
        stepCount,
        parallelGroupSize: step?.size ?? 1,
        laneRow,
        ttftRatioPercent
      };
    }

    return {
      call,
      startOffsetMs,
      leftPercent: Math.min(100, startOffsetMs / bounds.durationMs * 100),
      widthPercent: Math.min(
        100,
        Math.max(0, durationMs / bounds.durationMs * 100)
      ),
      stepIndex: 0,
      stepCount: 0,
      parallelGroupSize: step?.size ?? 1,
      laneRow,
      ttftRatioPercent
    };
  });

  return {
    bounds,
    calls,
    stepCount,
    byCallId: new Map(calls.map((layout) => [layout.call.id, layout]))
  };
}

export function buildOverviewBuckets(
  trace: TraceView,
  bucketCount = OVERVIEW_BUCKET_COUNT,
  callsToAggregate: Call[] = trace.calls
): OverviewBucket[] {
  const safeBucketCount = Math.max(1, Math.floor(bucketCount));
  const bounds = getTraceBounds(trace);
  const buckets = Array.from({ length: safeBucketCount }, (_, index) => ({
    startRatio: index / safeBucketCount,
    endRatio: (index + 1) / safeBucketCount,
    callCount: 0,
    modelCount: 0,
    toolCount: 0,
    errorCount: 0
  }));

  for (const call of callsToAggregate) {
    const startedAt = parseTimestamp(call.startedAt) ?? bounds.startMs;
    const ratio = Math.min(
      0.999999,
      Math.max(0, (startedAt - bounds.startMs) / bounds.durationMs)
    );
    const bucket = buckets[Math.floor(ratio * safeBucketCount)];
    if (!bucket) {
      continue;
    }
    bucket.callCount += 1;
    if (call.type === 'model') {
      bucket.modelCount += 1;
    } else {
      bucket.toolCount += 1;
    }
    if (call.status === 'failed') {
      bucket.errorCount += 1;
    }
  }

  return buckets;
}

export function segmentTurnGroups(
  groups: TurnCallGroup[],
  maxCalls = SEGMENT_CALL_LIMIT
): TurnCallGroup[][] {
  const parts = groups.flatMap<TurnCallGroup>((group) => {
    if (group.calls.length <= maxCalls) {
      return [group];
    }
    const chunkCount = Math.ceil(group.calls.length / maxCalls);
    return Array.from({ length: chunkCount }, (_, index) => ({
      ...group,
      calls: group.calls.slice(index * maxCalls, (index + 1) * maxCalls),
      continuation: index + 1,
      totalParts: chunkCount
    }));
  });

  const segments: TurnCallGroup[][] = [];
  let current: TurnCallGroup[] = [];
  let currentCallCount = 0;

  for (const group of parts) {
    if (
      current.length > 0 &&
      currentCallCount + group.calls.length > maxCalls
    ) {
      segments.push(current);
      current = [];
      currentCallCount = 0;
    }
    current.push(group);
    currentCallCount += group.calls.length;
  }

  if (current.length > 0) {
    segments.push(current);
  }

  return segments.length > 0 ? segments : [[]];
}

export function findSegmentForCall(
  segments: TurnCallGroup[][],
  callId: string | null
): number {
  if (!callId) {
    return 0;
  }
  const index = segments.findIndex((segment) =>
    segment.some((group) => group.calls.some((call) => call.id === callId))
  );
  return index < 0 ? 0 : index;
}

export function formatDuration(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '未知';
  }
  if (value < 1_000) {
    return `${Math.round(value)} ms`;
  }
  if (value < 60_000) {
    const seconds = value / 1_000;
    return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
  }
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.round((value % 60_000) / 1_000);
  return `${minutes}m ${seconds}s`;
}

export function formatTimestamp(value: string): string {
  const parsed = parseTimestamp(value);
  if (parsed === null) {
    return '未知';
  }
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    hour12: false
  }).format(parsed);
}

export function formatDateTime(value: string | null): string {
  if (!value) {
    return '未知';
  }
  const parsed = parseTimestamp(value);
  if (parsed === null) {
    return '未知';
  }
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(parsed);
}

export function statusLabel(status: Call['status'] | Turn['status']): string {
  return {
    success: '成功',
    failed: '失败',
    cancelled: '取消',
    unknown: '未知'
  }[status];
}

function sortCalls(calls: Call[]): Call[] {
  return [...calls].sort((left, right) => {
    const timeComparison = left.startedAt.localeCompare(right.startedAt);
    if (timeComparison !== 0) {
      return timeComparison;
    }
    if ((right.durationMs ?? 0) !== (left.durationMs ?? 0)) {
      return (right.durationMs ?? 0) - (left.durationMs ?? 0);
    }
    if (left.type !== right.type) {
      return left.type === 'model' ? -1 : 1;
    }
    return left.id.localeCompare(right.id);
  });
}
