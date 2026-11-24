import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToolCall } from '@pi-trace-visual/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { TraceCatalog } from '../src/catalog/trace-catalog.js';
import { safeFileSegment } from '../src/domain/trace-builder.js';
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

  it('serves redacted raw content only for the matching Trace call', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-'));
    const result = buildSuccessfulTrace('raw-session');
    const rawPayload = result.rawPayloads[0];
    if (!rawPayload) {
      throw new Error('test raw payload missing');
    }
    rawPayload.content = {
      arguments: {
        path: 'src/index.ts',
        apiKey: 'sk-test-secret-value',
        password: 'do-not-return'
      },
      result: {
        headers: {
          authorization: 'Bearer hidden-token'
        },
        text: 'safe content'
      }
    };
    await new TraceWriter(root).write(result.record, result.rawPayloads);
    const toolCall = result.record.calls.find((call) => call.type === 'tool');
    if (!toolCall) {
      throw new Error('test tool call missing');
    }
    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/traces/${result.record.meta.traceId}/calls/${toolCall.id}/raw`,
      headers: { host: '127.0.0.1:8787' }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json().data).toMatchObject({
      callId: toolCall.id,
      contentType: 'application/json',
      truncated: false,
      redactedFields: expect.arrayContaining([
        'arguments.apiKey',
        'arguments.password',
        'result.headers.authorization'
      ])
    });
    expect(response.body).not.toContain('sk-test-secret-value');
    expect(response.body).not.toContain('do-not-return');
    expect(response.body).not.toContain('hidden-token');
    expect(response.body).toContain('[REDACTED]');
  });

  it('returns explicit JSON errors for missing, mismatched, denied, and invalid raw requests', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-errors-'));
    const writer = new TraceWriter(root);
    const missingRaw = buildSuccessfulTrace('raw-missing');
    await writer.write(missingRaw.record);
    const missingTool = missingRaw.record.calls.find(
      (call) => call.type === 'tool'
    );
    if (!missingTool) {
      throw new Error('missing raw tool call missing');
    }

    const unsafeRaw = buildSuccessfulTrace('raw-unsafe');
    const unsafeTool = unsafeRaw.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!unsafeTool) {
      throw new Error('unsafe raw tool call missing');
    }
    unsafeTool.tool.rawRef =
      'raw/../../.pi/agent/auth.json';
    await writer.write(unsafeRaw.record, unsafeRaw.rawPayloads);

    const absoluteRaw = buildSuccessfulTrace('raw-absolute');
    const absoluteTool = absoluteRaw.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!absoluteTool) {
      throw new Error('absolute raw tool call missing');
    }
    absoluteTool.tool.rawRef = '/tmp/auth.json';
    await writer.write(absoluteRaw.record, absoluteRaw.rawPayloads);

    const directoryRaw = buildSuccessfulTrace('raw-directory');
    const directoryTool = directoryRaw.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!directoryTool) {
      throw new Error('directory raw tool call missing');
    }
    directoryTool.tool.rawRef =
      'raw/directory/directory.raw.json';
    await writer.write(directoryRaw.record);
    await mkdir(
      join(root, 'v1', directoryTool.tool.rawRef),
      { recursive: true }
    );

    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);

    const missingRawResponse = await rawRequest(
      app,
      missingRaw.record.meta.traceId,
      missingTool.id
    );
    const missingTraceResponse = await rawRequest(
      app,
      '00000000-0000-4000-8000-000000000000',
      missingTool.id
    );
    const mismatchResponse = await rawRequest(
      app,
      missingRaw.record.meta.traceId,
      'tool-from-another-trace'
    );
    const deniedResponse = await rawRequest(
      app,
      unsafeRaw.record.meta.traceId,
      unsafeTool.id
    );
    const absoluteDeniedResponse = await rawRequest(
      app,
      absoluteRaw.record.meta.traceId,
      absoluteTool.id
    );
    const directoryDeniedResponse = await rawRequest(
      app,
      directoryRaw.record.meta.traceId,
      directoryTool.id
    );
    const invalidIdResponse = await app.inject({
      method: 'GET',
      url: `/api/v1/traces/${encodeURIComponent('bad$id')}/calls/${unsafeTool.id}/raw`,
      headers: { host: '127.0.0.1:8787' }
    });

    expect(missingRawResponse.statusCode).toBe(404);
    expect(missingRawResponse.json().error.code).toBe(
      'RAW_PAYLOAD_UNAVAILABLE'
    );
    expect(missingTraceResponse.statusCode).toBe(404);
    expect(missingTraceResponse.json().error.code).toBe('TRACE_NOT_FOUND');
    expect(mismatchResponse.statusCode).toBe(404);
    expect(mismatchResponse.json().error.code).toBe('CALL_NOT_FOUND');
    expect(deniedResponse.statusCode).toBe(403);
    expect(deniedResponse.json().error.code).toBe('RAW_PAYLOAD_DENIED');
    expect(deniedResponse.headers['cache-control']).toBe('no-store');
    expect(absoluteDeniedResponse.statusCode).toBe(403);
    expect(absoluteDeniedResponse.json().error.code).toBe(
      'RAW_PAYLOAD_DENIED'
    );
    expect(directoryDeniedResponse.statusCode).toBe(403);
    expect(directoryDeniedResponse.json().error.code).toBe(
      'RAW_PAYLOAD_DENIED'
    );
    expect(invalidIdResponse.statusCode).toBe(400);
    expect(invalidIdResponse.json().error.code).toBe('INVALID_ID');
  });

  it('rejects raw symlink escapes without reading the target file', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-link-'));
    const outside = await mkdtemp(join(tmpdir(), 'pi-trace-secret-'));
    const secretPath = join(outside, 'auth.json');
    await writeFile(secretPath, '{"token":"must-not-leak"}', 'utf8');

    const result = buildSuccessfulTrace('raw-link');
    await new TraceWriter(root).write(result.record, result.rawPayloads);
    const toolCall = result.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!toolCall || !toolCall.tool.rawRef) {
      throw new Error('symlink test tool call missing');
    }
    const rawPath = join(root, 'v1', toolCall.tool.rawRef);
    await rm(rawPath);
    await symlink(secretPath, rawPath);

    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);

    const response = await rawRequest(
      app,
      result.record.meta.traceId,
      toolCall.id
    );

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('RAW_PAYLOAD_DENIED');
    expect(response.body).not.toContain('must-not-leak');
    expect(await readFile(secretPath, 'utf8')).toContain('must-not-leak');
  });

  it('denies a raw document whose callId does not match the requested call', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-mismatch-'));
    const result = buildSuccessfulTrace('raw-document-mismatch');
    await new TraceWriter(root).write(result.record, result.rawPayloads);
    const toolCall = result.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!toolCall || !toolCall.tool.rawRef) {
      throw new Error('raw mismatch tool call missing');
    }
    const rawPath = join(root, 'v1', toolCall.tool.rawRef);
    const rawDocument = JSON.parse(await readFile(rawPath, 'utf8')) as {
      callId: string;
    };
    rawDocument.callId = 'different-call';
    await writeFile(rawPath, JSON.stringify(rawDocument), 'utf8');

    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);

    const response = await rawRequest(
      app,
      result.record.meta.traceId,
      toolCall.id
    );

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('RAW_PAYLOAD_DENIED');
  });

  it('denies rawRef bound to another trace directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-cross-trace-'));
    const result = buildSuccessfulTrace('raw-cross-trace');
    const writer = new TraceWriter(root);
    await writer.write(result.record, result.rawPayloads);
    const toolCall = result.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!toolCall || !toolCall.tool.rawRef) {
      throw new Error('cross-trace raw call missing');
    }

    const originalRawPath = join(root, 'v1', toolCall.tool.rawRef);
    const originalRaw = await readFile(originalRawPath, 'utf8');
    const otherTraceId = '11111111-1111-4111-8111-111111111111';
    const otherRawRef =
      `raw/${safeFileSegment(otherTraceId)}/${safeFileSegment(toolCall.id)}.raw.json`;
    const otherRawPath = join(root, 'v1', otherRawRef);
    await mkdir(join(root, 'v1', 'raw', safeFileSegment(otherTraceId)), {
      recursive: true
    });
    await writeFile(otherRawPath, originalRaw, 'utf8');
    toolCall.tool.rawRef = otherRawRef;
    await writer.write(result.record);

    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);
    const response = await rawRequest(
      app,
      result.record.meta.traceId,
      toolCall.id
    );

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('RAW_PAYLOAD_DENIED');
    expect(response.body).not.toContain('file content');
  });

  it('denies raw documents with an unsupported schema version', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-raw-schema-'));
    const result = buildSuccessfulTrace('raw-schema-version');
    await new TraceWriter(root).write(result.record, result.rawPayloads);
    const toolCall = result.record.calls.find(
      (call): call is ToolCall => call.type === 'tool'
    );
    if (!toolCall || !toolCall.tool.rawRef) {
      throw new Error('raw schema call missing');
    }

    const rawPath = join(root, 'v1', toolCall.tool.rawRef);
    const rawDocument = JSON.parse(await readFile(rawPath, 'utf8')) as {
      schemaVersion: number;
    };
    rawDocument.schemaVersion = 2;
    await writeFile(rawPath, JSON.stringify(rawDocument), 'utf8');

    const app = await buildApp({
      catalog: new TraceCatalog({ root })
    });
    apps.push(app);
    const response = await rawRequest(
      app,
      result.record.meta.traceId,
      toolCall.id
    );

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('RAW_PAYLOAD_DENIED');
  });
});

async function rawRequest(
  app: Awaited<ReturnType<typeof buildApp>>,
  traceId: string,
  callId: string
) {
  return app.inject({
    method: 'GET',
    url: `/api/v1/traces/${traceId}/calls/${callId}/raw`,
    headers: { host: '127.0.0.1:8787' }
  });
}
