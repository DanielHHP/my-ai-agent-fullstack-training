import type {
  ModelCall,
  TraceRecord,
  TraceSummary
} from '@pi-trace-visual/shared';

interface ModelAggregate {
  model: string;
  count: number;
  totalDurationMs: number;
  firstStartedAt: number;
}

function parseTime(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

function isModelCall(call: TraceRecord['calls'][number]): call is ModelCall {
  return call.type === 'model';
}

export function summarizeTrace(record: TraceRecord): TraceSummary {
  const models = new Map<string, ModelAggregate>();

  for (const call of record.calls) {
    if (!isModelCall(call)) {
      continue;
    }

    const name = call.model.model;
    const aggregate = models.get(name) ?? {
      model: name,
      count: 0,
      totalDurationMs: 0,
      firstStartedAt: parseTime(call.startedAt)
    };
    aggregate.count += 1;
    aggregate.totalDurationMs += call.model.generationMs;
    aggregate.firstStartedAt = Math.min(
      aggregate.firstStartedAt,
      parseTime(call.startedAt)
    );
    models.set(name, aggregate);
  }

  const mainModel =
    [...models.values()].sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }
      if (right.totalDurationMs !== left.totalDurationMs) {
        return right.totalDurationMs - left.totalDurationMs;
      }
      return left.firstStartedAt - right.firstStartedAt;
    })[0]?.model ?? null;

  const modelCallCount = record.calls.filter(isModelCall).length;
  const toolCallCount = record.calls.length - modelCallCount;

  return {
    totalDurationMs: record.trace.durationMs,
    turnCount: record.turns.length,
    callCount: record.calls.length,
    modelCallCount,
    toolCallCount,
    errorCount: record.calls.filter((call) => call.status === 'failed').length,
    mainModel
  };
}
