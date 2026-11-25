import { describe, expect, it } from 'vitest';
import {
  buildOverviewBuckets,
  calculateTimelineLayout,
  deriveTraceSummary,
  findSegmentForCall,
  formatDateTime,
  formatDuration,
  formatTimestamp,
  getTraceBounds,
  segmentTurnGroups,
  statusLabel
} from '../features/trace/trace-data';
import {
  createParallelTrace,
  createTraceFixture,
  createTraceWithCallCount
} from '../test/factories/trace-factory';

describe('trace data helpers', () => {
  it('formats known and unknown time values', () => {
    expect(formatDuration(null)).toBe('未知');
    expect(formatDuration(500)).toBe('500 ms');
    expect(formatDuration(1_500)).toBe('1.50 s');
    expect(formatDuration(12_500)).toBe('12.5 s');
    expect(formatDuration(65_000)).toBe('1m 5s');
    expect(formatTimestamp('invalid')).toBe('未知');
    expect(formatDateTime(null)).toBe('未知');
    expect(formatDateTime('invalid')).toBe('未知');
    expect(formatDateTime('2026-01-01T00:00:00.000Z')).not.toBe('未知');
    expect(formatTimestamp('2026-01-01T00:00:00.000Z')).not.toBe('未知');
  });

  it('builds overview buckets from real call density', () => {
    const buckets = buildOverviewBuckets(createParallelTrace(), 8);

    expect(buckets).toHaveLength(8);
    expect(buckets.reduce((sum, bucket) => sum + bucket.callCount, 0)).toBe(5);
    expect(
      buckets.reduce((sum, bucket) => sum + bucket.modelCount, 0)
    ).toBe(2);
    expect(
      buckets.reduce((sum, bucket) => sum + bucket.errorCount, 0)
    ).toBe(1);
  });

  it('uses the latest captured range when a partial trace has no endedAt', () => {
    const trace = {
      ...createParallelTrace(),
      endedAt: null,
      summary: {
        ...createParallelTrace().summary,
        totalDurationMs: null
      }
    };
    const bounds = getTraceBounds(trace);

    expect(bounds.durationMs).toBe(3_800);
    expect(deriveTraceSummary(trace).totalDurationMs).toBe(3_800);
  });

  it('handles traces without model calls or calls entirely', () => {
    const trace = createTraceFixture({
      turns: [],
      calls: [],
      startedAt: '2026-01-01T00:00:00.000Z',
      endedAt: null,
      summary: {
        totalDurationMs: null,
        mainModel: null
      }
    });

    expect(deriveTraceSummary(trace)).toMatchObject({
      totalDurationMs: 0,
      callCount: 0,
      modelCallCount: 0,
      toolCallCount: 0,
      mainModel: null
    });
    expect(calculateTimelineLayout(trace, 'equal-step').stepCount).toBe(1);
  });

  it('finds the containing render segment for a selected call', () => {
    const trace = createTraceWithCallCount(1_000);
    const segments = segmentTurnGroups(
      [
        {
          id: 'single-turn',
          turn: trace.turns[0] ?? null,
          label: 'Turn 1',
          calls: trace.calls,
          continuation: 1,
          totalParts: 1
        }
      ],
      200
    );

    expect(segments).toHaveLength(5);
    expect(findSegmentForCall(segments, 'call-450')).toBe(2);
    expect(findSegmentForCall(segments, null)).toBe(0);
    expect(findSegmentForCall(segments, 'missing')).toBe(0);
  });

  it('maps status values to readable Chinese labels', () => {
    expect(statusLabel('success')).toBe('成功');
    expect(statusLabel('failed')).toBe('失败');
    expect(statusLabel('cancelled')).toBe('取消');
    expect(statusLabel('unknown')).toBe('未知');
  });
});
