import { mkdir, mkdtemp, readFile, stat, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TraceWriter } from '../src/persistence/trace-writer.js';
import {
  assertPathInsideRoot,
  assertSafeTraceRoot
} from '../src/catalog/trace-root.js';
import { buildSuccessfulTrace } from './helpers.js';

describe('TraceWriter', () => {
  it('writes trace and raw payloads atomically with private permissions', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-writer-'));
    const result = buildSuccessfulTrace('session-write');
    const writer = new TraceWriter(root);

    const written = await writer.write(result.record, result.rawPayloads);
    const traceStats = await stat(written.tracePath);
    const persisted = JSON.parse(await readFile(written.tracePath, 'utf8')) as {
      meta: { traceId: string };
    };

    expect(persisted.meta.traceId).toBe(result.record.meta.traceId);
    expect(traceStats.mode & 0o777).toBe(0o600);
    expect(written.rawCount).toBe(1);
  });

  it('does not overwrite an existing trace when validation fails', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-writer-'));
    const result = buildSuccessfulTrace('session-invalid');
    const writer = new TraceWriter(root);
    const written = await writer.write(result.record, result.rawPayloads);
    const original = await readFile(written.tracePath, 'utf8');

    const invalid = {
      ...result.record,
      schemaVersion: 99
    } as unknown as typeof result.record;

    await expect(writer.write(invalid, [])).rejects.toThrow();
    expect(await readFile(written.tracePath, 'utf8')).toBe(original);
  });

  it('rejects traces that violate TTFT invariants', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-writer-'));
    const result = buildSuccessfulTrace('session-invariant');
    const invalid = structuredClone(result.record);
    const model = invalid.calls.find((call) => call.type === 'model');
    if (!model || model.type !== 'model') {
      throw new Error('Expected a model call fixture');
    }
    model.model.ttftMs = model.model.generationMs + 1;

    const writer = new TraceWriter(root);
    await expect(writer.write(invalid, [])).rejects.toThrow(
      'TTFT_EXCEEDS_GENERATION'
    );
  });

  it('truncates raw payload files at the configured limit', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-writer-'));
    const result = buildSuccessfulTrace('session-raw-limit');
    const rawPayload = result.rawPayloads[0];
    if (!rawPayload) {
      throw new Error('Expected a raw payload fixture');
    }
    rawPayload.content = {
      data: 'x'.repeat(2_000)
    };
    const toolCall = result.record.calls.find((call) => call.type === 'tool');
    if (!toolCall || toolCall.type !== 'tool' || !toolCall.tool.rawRef) {
      throw new Error('Expected a tool raw reference');
    }

    const writer = new TraceWriter(root, 256);
    await writer.write(result.record, result.rawPayloads);
    const raw = JSON.parse(
      await readFile(join(root, 'v1', toolCall.tool.rawRef), 'utf8')
    ) as { truncated: boolean };

    expect(raw.truncated).toBe(true);
  });

  it('rejects broad unsafe roots before writing', async () => {
    const result = buildSuccessfulTrace('session-unsafe-root');
    const writer = new TraceWriter('/');
    await expect(writer.write(result.record, [])).rejects.toThrow(
      'UNSAFE_TRACE_ROOT'
    );
  });

  it('rejects paths outside the configured trace root', () => {
    const root = '/tmp/safe-trace-root';
    expect(() => assertPathInsideRoot(root, '/tmp/other/file.json')).toThrow(
      'PATH_OUTSIDE_TRACE_ROOT'
    );
    expect(() => assertSafeTraceRoot('/')).toThrow('UNSAFE_TRACE_ROOT');
  });

  it('rejects a symbolic-link trace root', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'pi-trace-links-'));
    const target = join(parent, 'target');
    const link = join(parent, 'link');
    await mkdir(target);
    await symlink(target, link);

    expect(() => assertSafeTraceRoot(link)).toThrow('UNSAFE_TRACE_ROOT');
  });
});
