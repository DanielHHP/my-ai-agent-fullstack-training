import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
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

  it('serves the SPA shell for trace deep links but keeps JSON 404s', async () => {
    const staticRoot = await mkdtemp(join(tmpdir(), 'pi-trace-static-'));
    await mkdir(join(staticRoot, 'assets'), { recursive: true });
    await writeFile(
      join(staticRoot, 'index.html'),
      '<!doctype html><html><body><div id="app">spa-shell</div></body></html>',
      'utf8'
    );
    const app = await buildApp({ staticRoot });
    apps.push(app);

    const deepLink = await app.inject({
      method: 'GET',
      url: '/traces/75c5926e-0da9-4b7c-bcb0-a074c33d8105',
      headers: { host: '127.0.0.1:8787' }
    });
    const exampleLink = await app.inject({
      method: 'GET',
      url: '/examples/default',
      headers: { host: '127.0.0.1:8787' }
    });
    const apiMissing = await app.inject({
      method: 'GET',
      url: '/api/v1/missing',
      headers: { host: '127.0.0.1:8787' }
    });
    const unknownRoute = await app.inject({
      method: 'GET',
      url: '/not-an-app-route',
      headers: { host: '127.0.0.1:8787' }
    });

    expect(deepLink.statusCode).toBe(200);
    expect(deepLink.headers['content-type']).toContain('text/html');
    expect(deepLink.body).toContain('spa-shell');
    expect(exampleLink.statusCode).toBe(200);
    expect(exampleLink.body).toContain('spa-shell');
    expect(apiMissing.statusCode).toBe(404);
    expect(apiMissing.json().error.code).toBe('ROUTE_NOT_FOUND');
    expect(unknownRoute.statusCode).toBe(404);
    expect(unknownRoute.json().error.code).toBe('ROUTE_NOT_FOUND');
  });
});
