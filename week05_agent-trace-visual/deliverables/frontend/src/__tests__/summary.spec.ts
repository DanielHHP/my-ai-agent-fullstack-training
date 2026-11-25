import { describe, expect, it } from 'vitest';
import { createParallelTrace, createTraceFixture, makeModelCall, makeToolCall } from '../test/factories/trace-factory';
import { deriveTraceSummary } from '../features/trace/trace-data';

describe('deriveTraceSummary', () => {
  it('derives counts from calls and counts only failed calls as errors', () => {
    const trace = createParallelTrace();
    const summary = deriveTraceSummary(trace);

    expect(summary.callCount).toBe(5);
    expect(summary.modelCallCount).toBe(2);
    expect(summary.toolCallCount).toBe(3);
    expect(summary.callCount).toBe(
      summary.modelCallCount + summary.toolCallCount
    );
    expect(summary.turnCount).toBe(2);
    expect(summary.errorCount).toBe(1);
  });

  it('chooses the main model by count, total duration, then earliest start', () => {
    const calls = [
      makeModelCall({
        id: 'a-1',
        turnId: 'turn-1',
        startMs: 0,
        durationMs: 100,
        model: 'model-a'
      }),
      makeModelCall({
        id: 'a-2',
        turnId: 'turn-1',
        startMs: 200,
        durationMs: 200,
        model: 'model-a'
      }),
      makeModelCall({
        id: 'b-1',
        turnId: 'turn-1',
        startMs: 400,
        durationMs: 250,
        model: 'model-b'
      }),
      makeModelCall({
        id: 'b-2',
        turnId: 'turn-1',
        startMs: 700,
        durationMs: 150,
        model: 'model-b'
      }),
      makeToolCall({
        id: 'tool-cancelled',
        turnId: 'turn-1',
        startMs: 900,
        durationMs: 50,
        status: 'cancelled'
      })
    ];
    const trace = createTraceFixture({
      turns: [],
      calls
    });

    expect(deriveTraceSummary(trace).mainModel).toBe('model-b');
    expect(deriveTraceSummary(trace).errorCount).toBe(0);
  });

  it('uses the earliest call when model count and duration are tied', () => {
    const calls = [
      makeModelCall({
        id: 'later-first-in-input',
        turnId: 'turn-1',
        startMs: 500,
        durationMs: 100,
        model: 'model-later'
      }),
      makeModelCall({
        id: 'earlier-second-in-input',
        turnId: 'turn-1',
        startMs: 100,
        durationMs: 100,
        model: 'model-earlier'
      })
    ];
    const trace = createTraceFixture({
      turns: [],
      calls
    });

    expect(deriveTraceSummary(trace).mainModel).toBe('model-earlier');
  });
});
