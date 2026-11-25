import { describe, expect, it } from 'vitest';
import {
  calculateTimelineLayout,
  FULL_RENDER_CALL_LIMIT,
  groupCallsByTurn,
  SEGMENT_CALL_LIMIT,
  segmentTurnGroups
} from '../features/trace/trace-data';
import {
  createLargeTrace,
  createParallelTrace,
  createTraceWithCallCount
} from '../test/factories/trace-factory';

describe('timeline layout', () => {
  it('positions real-duration bars by startedAt and durationMs', () => {
    const trace = createParallelTrace();
    const layout = calculateTimelineLayout(trace, 'duration');
    const modelOne = layout.byCallId.get('model-1');
    const toolOne = layout.byCallId.get('tool-1');

    expect(modelOne?.leftPercent).toBe(0);
    expect(modelOne?.widthPercent).toBe(25);
    expect(toolOne?.leftPercent).toBe(6.25);
    expect(toolOne?.widthPercent).toBe(7.5);
    expect((toolOne?.leftPercent ?? 100) < 25).toBe(true);
    expect(modelOne?.ttftRatioPercent).toBe(10);
    expect(modelOne?.laneRow).toBe(0);
    expect(toolOne?.laneRow).toBe(0);
    expect(layout.byCallId.get('tool-2')?.laneRow).toBe(1);
  });

  it('keeps overlapping calls in one equal visual step', () => {
    const trace = createParallelTrace();
    const layout = calculateTimelineLayout(trace, 'equal-step');
    const concurrentCalls = ['model-1', 'tool-1', 'tool-2'].map((callId) =>
      layout.byCallId.get(callId)
    );

    expect(new Set(concurrentCalls.map((call) => call?.leftPercent)).size).toBe(1);
    expect(new Set(concurrentCalls.map((call) => call?.widthPercent)).size).toBe(1);
    expect(concurrentCalls[0]?.parallelGroupSize).toBe(3);
    expect(layout.byCallId.get('model-2')?.leftPercent).toBeGreaterThan(
      concurrentCalls[0]?.leftPercent ?? 0
    );
  });

  it('does not mutate original call timestamps or durations when modes switch', () => {
    const trace = createParallelTrace();
    const original = structuredClone(trace.calls);

    calculateTimelineLayout(trace, 'duration');
    calculateTimelineLayout(trace, 'equal-step');

    expect(trace.calls).toEqual(original);
  });

  it('assigns every call to its Turn group', () => {
    const trace = createParallelTrace();
    const groups = groupCallsByTurn(trace);

    expect(groups.map((group) => group.label)).toEqual(['Turn 1', 'Turn 2']);
    expect(groups[0]?.calls.map((call) => call.id)).toEqual([
      'model-1',
      'tool-1',
      'tool-2'
    ]);
    expect(groups[1]?.calls.map((call) => call.id)).toEqual([
      'model-2',
      'tool-3'
    ]);
  });

  it('lays out 50 Turns and 500 Calls without dropping data', () => {
    const trace = createLargeTrace();
    const layout = calculateTimelineLayout(trace, 'duration');

    expect(trace.turns).toHaveLength(50);
    expect(trace.calls).toHaveLength(500);
    expect(layout.calls).toHaveLength(500);
    expect(groupCallsByTurn(trace)).toHaveLength(50);
    expect(trace.calls.length).toBeLessThan(FULL_RENDER_CALL_LIMIT);
  });

  it('segments 2000-call traces into bounded render groups', () => {
    const trace = createTraceWithCallCount(2_000);
    const groups = groupCallsByTurn(trace);
    const segments = segmentTurnGroups(groups, SEGMENT_CALL_LIMIT);
    const renderedCalls = segments.reduce(
      (count, segment) =>
        count +
        segment.reduce((segmentCount, group) => segmentCount + group.calls.length, 0),
      0
    );

    expect(trace.calls).toHaveLength(2_000);
    expect(segments.length).toBeGreaterThan(1);
    expect(
      segments.every((segment) =>
        segment.reduce((count, group) => count + group.calls.length, 0) <=
        SEGMENT_CALL_LIMIT
      )
    ).toBe(true);
    expect(renderedCalls).toBe(2_000);
  });
});
