import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  findTraceInvariantErrors,
  TraceViewSchema
} from '@pi-trace-visual/shared';
import type { TraceCatalog } from '../src/catalog/trace-catalog.js';
import {
  createDefaultExampleRecord,
  createDefaultExampleTrace,
  loadDefaultExampleTrace
} from '../src/examples/default-trace.js';
import { buildApp } from '../src/server/app.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('default example trace', () => {
  it('is a schema-valid TraceView with the required scenario mix', () => {
    const record = createDefaultExampleRecord();
    const example = createDefaultExampleTrace();
    const tools = example.calls.filter((call) => call.type === 'tool');
    const toolNames = new Set(tools.map((call) => call.tool.toolName));

    expect(TraceViewSchema.safeParse(example).success).toBe(true);
    expect(findTraceInvariantErrors(record)).toEqual([]);
    expect(example.isExample).toBe(true);
    expect(example.turns).toHaveLength(2);
    expect(tools).toHaveLength(3);
    expect(toolNames).toEqual(new Set(['read', 'bash', 'write']));
    expect(tools.map((call) => call.status)).toEqual(
      expect.arrayContaining(['success', 'failed', 'cancelled'])
    );
    expect(example.calls.some((call) => call.status === 'failed')).toBe(true);
    expect(
      example.relations.some(
        (relation) =>
          relation.kind === 'parallel' &&
          relation.evidence === 'time-overlap'
      )
    ).toBe(true);
    expect(
      example.calls.filter((call) => call.parentCallId !== null).length
    ).toBeGreaterThanOrEqual(2);
    expect(tools.every((call) => call.tool.rawRef === null)).toBe(true);
    expect(JSON.stringify(example)).not.toMatch(
      /\/Users\/|\/home\/|authorization|bearer|api[_-]?key|password/i
    );
  });

  it('derives every summary field from the example record', () => {
    const record = createDefaultExampleRecord();
    const example = createDefaultExampleTrace();
    const expected = {
      totalDurationMs:
        Date.parse(record.trace.endedAt ?? '') -
        Date.parse(record.trace.startedAt),
      turnCount: record.turns.length,
      callCount: record.calls.length,
      modelCallCount: record.calls.filter((call) => call.type === 'model')
        .length,
      toolCallCount: record.calls.filter((call) => call.type === 'tool').length,
      errorCount: record.calls.filter((call) => call.status === 'failed')
        .length,
      mainModel: 'demo-summary'
    };

    expect(example.summary).toEqual(expected);
    expect(example.summary).toMatchObject({
      totalDurationMs: 7_200,
      turnCount: 2,
      callCount: 5,
      modelCallCount: 2,
      toolCallCount: 3,
      errorCount: 1
    });
  });

  it('serves the bundled example without touching the real catalog', async () => {
    const catalog = {
      listSessions: vi.fn(() => Promise.reject(new Error('catalog touched'))),
      listTraces: vi.fn(() => Promise.reject(new Error('catalog touched'))),
      getTrace: vi.fn(() => Promise.reject(new Error('catalog touched'))),
      getCallRaw: vi.fn(() => Promise.reject(new Error('catalog touched'))),
      getWarnings: vi.fn(() => [])
    } as unknown as TraceCatalog;
    const app = await buildApp({ catalog });
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/examples/default',
      headers: { host: '127.0.0.1:8787' }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toContain('max-age=0');
    expect(response.json().data).toMatchObject({
      traceId: 'example-default',
      isExample: true,
      summary: {
        turnCount: 2,
        callCount: 5,
        modelCallCount: 2,
        toolCallCount: 3,
        errorCount: 1
      }
    });
    expect(catalog.listSessions).not.toHaveBeenCalled();
    expect(catalog.listTraces).not.toHaveBeenCalled();
    expect(catalog.getTrace).not.toHaveBeenCalled();
    expect(catalog.getCallRaw).not.toHaveBeenCalled();
  });

  it('returns the unified JSON error envelope when the example is invalid', async () => {
    const app = await buildApp({
      exampleLoader: () => ({ schemaVersion: 1, traceId: 'invalid' })
    });
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/examples/default',
      headers: { host: '127.0.0.1:8787' }
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: {
        code: 'EXAMPLE_LOAD_FAILED',
        message: 'The bundled example trace could not be loaded.',
        requestId: expect.any(String)
      }
    });
    expect(loadDefaultExampleTrace().isExample).toBe(true);
  });
});
