import type { Clock } from '../src/domain/clock.js';
import {
  TraceBuilder,
  type TraceBuildResult
} from '../src/domain/trace-builder.js';

export class ManualClock implements Clock {
  private wall: number;
  private monotonic: number;

  constructor(wall = 1_700_000_000_000, monotonic = 100) {
    this.wall = wall;
    this.monotonic = monotonic;
  }

  wallNow(): number {
    return this.wall;
  }

  monotonicNow(): number {
    return this.monotonic;
  }

  advance(milliseconds: number): void {
    this.wall += milliseconds;
    this.monotonic += milliseconds;
  }
}

export function createBuilder(
  clock: Clock,
  overrides: {
    sessionId?: string;
    sessionName?: string;
  } = {}
): TraceBuilder {
  return new TraceBuilder({
    sessionId: overrides.sessionId ?? 'session-1',
    sessionName: overrides.sessionName ?? 'Test session',
    sessionStartedAt: '2026-11-24T00:00:00.000Z',
    cwd: '/workspace/demo-project',
    piVersion: '1.5.2',
    clock
  });
}

export function buildSuccessfulTrace(
  sessionId = 'session-1',
  sessionName = 'Test session'
): TraceBuildResult {
  const clock = new ManualClock();
  const builder = createBuilder(clock, { sessionId, sessionName });
  builder.setPendingInputSummary('Inspect the project');
  builder.startTurn(1);
  builder.beginModelCall('deepseek', 'deepseek-chat');
  clock.advance(100);
  builder.observeModelOutput('thinking');
  clock.advance(400);
  builder.finishModelCall({
    provider: 'deepseek',
    model: 'deepseek-chat',
    usage: {
      input: 10,
      output: 20,
      totalTokens: 30,
      cacheRead: 0,
      cacheWrite: 0,
      reasoning: 2
    },
    stopReason: 'toolUse',
    status: 'success',
    outputSummary: 'Read the files.',
    errorSummary: null
  });
  builder.beginToolCall('tool-1', 'read', {
    path: '/workspace/demo-project/src/index.ts'
  });
  clock.advance(50);
  builder.finishToolCall('tool-1', { content: 'file content' }, false, 50);
  builder.endTurn(1);

  return builder.finish({ settled: true });
}
