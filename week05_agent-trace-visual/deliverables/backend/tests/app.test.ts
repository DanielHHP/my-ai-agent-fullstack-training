import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TraceCatalog } from '../src/catalog/trace-catalog.js';
import { TraceWriter } from '../src/persistence/trace-writer.js';
import { buildApp } from '../src/server/app.js';
import { buildSuccessfulTrace } from './helpers.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('local API scaffold', () => {
  it('returns health status', async () => {
    const app = await buildApp();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: {
        host: '127.0.0.1:8787'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('rejects non-local hosts', async () => {
    const app = await buildApp();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: {
        host: 'example.com'
      }
    });

    expect(response.statusCode).toBe(403);
  });

  it('returns the local workspace and metadata', async () => {
    const app = await buildApp();
    apps.push(app);

    const workspaceResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/workspaces',
      headers: { host: '127.0.0.1:8787' }
    });
    const metaResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/meta',
      headers: { host: '127.0.0.1:8787' }
    });

    expect(workspaceResponse.statusCode).toBe(200);
    expect(workspaceResponse.json().data.items[0].id).toBe('local');
    expect(metaResponse.json().data.schemaVersions).toEqual([1]);
  });

  it('serves catalog sessions and trace summary', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-app-'));
    const result = buildSuccessfulTrace('api-session');
    await new TraceWriter(root).write(result.record, result.rawPayloads);
    const catalog = new TraceCatalog({ root });
    const app = await buildApp({ catalog });
    apps.push(app);

    const sessionsResponse = await app.inject({
      method: 'GET',
      url: '/api/v1/sessions',
      headers: { host: '127.0.0.1:8787' }
    });
    const traceResponse = await app.inject({
      method: 'GET',
      url: `/api/v1/traces/${result.record.meta.traceId}`,
      headers: { host: '127.0.0.1:8787' }
    });

    expect(sessionsResponse.statusCode).toBe(200);
    expect(sessionsResponse.json().data.items[0]).toMatchObject({
      id: 'api-session',
      traceCount: 1
    });
    expect(traceResponse.statusCode).toBe(200);
    expect(traceResponse.json().data.summary.callCount).toBe(2);
  });
});
