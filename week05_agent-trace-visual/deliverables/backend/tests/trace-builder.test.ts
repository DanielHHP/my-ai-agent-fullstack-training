import { describe, expect, it } from 'vitest';
import { createBuilder, ManualClock } from './helpers.js';

describe('TraceBuilder', () => {
  it('builds model/tool calls and timing metrics', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.setPendingInputSummary('Inspect the project');
    builder.startTurn(1);
    builder.beginModelCall('deepseek', 'deepseek-chat');
    clock.advance(120);
    builder.observeModelOutput('thinking');
    clock.advance(300);
    builder.finishModelCall({
      provider: 'deepseek',
      model: 'deepseek-chat',
      usage: {
        input: 10,
        output: 20,
        totalTokens: 30,
        cacheRead: null,
        cacheWrite: null,
        reasoning: null
      },
      stopReason: 'toolUse',
      status: 'success',
      outputSummary: 'Read a file.',
      errorSummary: null
    });
    builder.beginToolCall('tool-1', 'read', {
      path: '/workspace/demo-project/a.ts'
    });
    clock.advance(80);
    builder.finishToolCall('tool-1', { content: 'ok' }, false, 80);
    builder.endTurn(1);

    const result = builder.finish({ settled: true });
    const model = result.record.calls.find((call) => call.type === 'model');

    expect(result.record.trace.completeness).toBe('complete');
    expect(result.record.trace.durationMs).toBe(500);
    expect(model?.model.ttftMs).toBe(120);
    expect(model?.model.firstOutputType).toBe('thinking');
    expect(model?.model.generationMs).toBe(420);
    expect(result.record.calls).toHaveLength(2);
    expect(result.rawPayloads).toHaveLength(1);
    expect(result.record.calls.find((call) => call.type === 'tool')?.tool.rawRef)
      .toContain('tool-1');
  });

  it('keeps retries and later turns in the same trace until settled', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);

    builder.startTurn(1);
    builder.beginModelCall('p', 'm');
    clock.advance(20);
    builder.finishModelCall({
      provider: 'p',
      model: 'm',
      usage: {
        input: null,
        output: null,
        totalTokens: null,
        cacheRead: null,
        cacheWrite: null,
        reasoning: null
      },
      stopReason: 'toolUse',
      status: 'success',
      outputSummary: 'first',
      errorSummary: null
    });
    builder.endTurn(1);
    builder.startTurn(2);
    builder.beginModelCall('p', 'm');
    clock.advance(30);
    builder.finishModelCall({
      provider: 'p',
      model: 'm',
      usage: {
        input: null,
        output: null,
        totalTokens: null,
        cacheRead: null,
        cacheWrite: null,
        reasoning: null
      },
      stopReason: 'stop',
      status: 'success',
      outputSummary: 'second',
      errorSummary: null
    });
    builder.endTurn(2);

    const result = builder.finish({ settled: true });
    expect(result.record.turns).toHaveLength(2);
    expect(result.record.calls).toHaveLength(2);
    expect(result.record.trace.completeness).toBe('complete');
  });

  it('does not mark the trace partial for an informational lifecycle warning', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.addWarning(
      'LOW_LEVEL_AGENT_RESTARTED',
      'Automatic retry stayed in the same trace.',
      'info'
    );
    builder.startTurn(1);
    builder.endTurn(1);
    builder.finish({ settled: true });

    const result = builder.finish({ settled: true });
    expect(result.record.trace.completeness).toBe(
      'complete'
    );
  });

  it('keeps unknown TTFT and marks unfinished calls partial', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.startTurn(1);
    builder.beginModelCall('p', 'm');
    clock.advance(25);
    builder.finishModelCall({
      provider: 'p',
      model: 'm',
      usage: {
        input: 1,
        output: 1,
        totalTokens: 2,
        cacheRead: null,
        cacheWrite: null,
        reasoning: null
      },
      stopReason: 'stop',
      status: 'success',
      outputSummary: 'done',
      errorSummary: null
    });
    builder.beginToolCall('unfinished-tool', 'bash', { command: 'echo hi' });

    const result = builder.finish({ settled: false });
    expect(result.record.calls).toHaveLength(1);
    expect(result.record.calls[0]?.type).toBe('model');
    if (result.record.calls[0]?.type === 'model') {
      expect(result.record.calls[0].model.ttftMs).toBeNull();
    }
    expect(result.record.trace.completeness).toBe('partial');
    expect(result.record.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining([
        'TRACE_NOT_SETTLED',
        'TOOL_CALL_NOT_FINALIZED',
        'TURN_END_MISSING'
      ])
    );
  });

  it('marks an aborted settled trace as cancelled', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.startTurn(1);
    const result = builder.finish({ settled: true, aborted: true });

    expect(result.record.trace.status).toBe('cancelled');
    expect(result.record.trace.completeness).toBe('partial');
  });

  it('records parallel and parent-child relations from evidence', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.startTurn(1);
    builder.beginToolCall('parent', 'codemode', {});
    builder.beginToolCall('child-a', 'read', {}, 'parent');
    builder.beginToolCall('child-b', 'bash', {}, 'parent');
    clock.advance(10);
    builder.finishToolCall('child-a', { ok: true }, false, 10);
    builder.finishToolCall('child-b', { ok: true }, false, 10);
    builder.finishToolCall('parent', { ok: true }, false, 10);
    builder.endTurn(1);

    const result = builder.finish({ settled: true });
    expect(result.record.relations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'parent-child' }),
        expect.objectContaining({ kind: 'parallel' })
      ])
    );
  });

  it('adds warnings for unmatched lifecycle events', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.beginToolCall('duplicate', 'read', {});
    builder.beginToolCall('duplicate', 'read', {});
    expect(builder.finishToolCall('missing', {}, false, 1)).toBeNull();
    builder.startTurn(2);
    builder.startTurn(3);
    builder.endTurn(99);
    builder.endTurn(3);

    const result = builder.finish({ settled: true });
    expect(result.record.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining([
        'TOOL_CALL_DUPLICATE',
        'TOOL_CALL_START_MISSING',
        'TURN_END_MISSING',
        'TURN_END_MISMATCH'
      ])
    );
  });

  it('drops an incomplete model request at shutdown', () => {
    const clock = new ManualClock();
    const builder = createBuilder(clock);
    builder.startTurn(1);
    builder.beginModelCall('p', 'm');
    const result = builder.finish({ settled: false });

    expect(result.record.calls).toHaveLength(0);
    expect(result.record.trace.completeness).toBe('partial');
    expect(result.record.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(['MODEL_CALL_NOT_FINALIZED', 'TRACE_NOT_SETTLED'])
    );
  });
});
