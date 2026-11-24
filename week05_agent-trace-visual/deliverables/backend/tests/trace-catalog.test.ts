import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TraceCatalog } from '../src/catalog/trace-catalog.js';
import { safeFileSegment } from '../src/domain/trace-builder.js';
import { TraceWriter } from '../src/persistence/trace-writer.js';
import { buildSuccessfulTrace } from './helpers.js';

describe('TraceCatalog', () => {
  it('groups traces by session and returns normalized summary views', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-catalog-'));
    const writer = new TraceWriter(root);
    const first = buildSuccessfulTrace('session-a', 'Session A');
    const second = buildSuccessfulTrace('session-a', 'Session A');
    await writer.write(first.record, first.rawPayloads);
    await writer.write(second.record, second.rawPayloads);

    const catalog = new TraceCatalog({ root });
    const sessions = await catalog.listSessions();
    const traces = await catalog.listTraces('session-a');
    const view = await catalog.getTrace(first.record.meta.traceId);

    expect(sessions).toEqual([
      expect.objectContaining({
        id: 'session-a',
        name: 'Session A',
        traceCount: 2
      })
    ]);
    expect(traces).toHaveLength(2);
    expect(view?.summary.callCount).toBe(2);
    expect(view?.calls).toHaveLength(2);
  });

  it('isolates invalid and unsupported files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-catalog-'));
    const writer = new TraceWriter(root);
    const valid = buildSuccessfulTrace('session-valid');
    await writer.write(valid.record, valid.rawPayloads);

    const brokenDir = join(
      root,
      'v1',
      'sessions',
      safeFileSegment('session-broken')
    );
    await mkdir(brokenDir, { recursive: true });
    await writeFile(join(brokenDir, 'broken.trace.json'), '{not-json', 'utf8');
    await writeFile(
      join(brokenDir, 'future.trace.json'),
      JSON.stringify({ schemaVersion: 2 }),
      'utf8'
    );

    const catalog = new TraceCatalog({ root });
    const sessions = await catalog.listSessions();

    expect(sessions.map((session) => session.id)).toEqual(['session-valid']);
    expect(catalog.getWarnings().map((warning) => warning.code)).toEqual(
      expect.arrayContaining([
        'TRACE_PARSE_FAILED',
        'UNSUPPORTED_TRACE_VERSION'
      ])
    );
  });

  it('returns null for an unknown session and trace', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-catalog-'));
    const catalog = new TraceCatalog({ root });

    expect(await catalog.listTraces('missing')).toBeNull();
    expect(await catalog.getTrace('missing')).toBeNull();
  });
});
