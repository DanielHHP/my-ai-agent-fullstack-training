import { randomUUID } from 'node:crypto';
import {
  chmod,
  mkdir,
  open,
  rename,
  rm
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { TraceRecord } from '@pi-trace-visual/shared';
import {
  findTraceInvariantErrors,
  TraceRecordSchema
} from '@pi-trace-visual/shared';
import { assertPathInsideRoot, assertSafeTraceRoot } from '../catalog/trace-root.js';
import { safeFileSegment, type RawPayload } from '../domain/trace-builder.js';
import { truncateUtf8 } from '../domain/redaction.js';

export interface TraceWriteResult {
  tracePath: string;
  rawCount: number;
}

export class TraceWriter {
  private readonly maxRawBytes: number;

  constructor(
    private readonly root: string,
    maxRawBytes = configuredRawLimit()
  ) {
    this.maxRawBytes = maxRawBytes;
  }

  async write(
    record: TraceRecord,
    rawPayloads: RawPayload[] = []
  ): Promise<TraceWriteResult> {
    const validated = TraceRecordSchema.parse(record);
    const invariantErrors = findTraceInvariantErrors(validated);
    if (invariantErrors.length > 0) {
      throw new Error(`TRACE_INVARIANT_FAILED:${invariantErrors.join(',')}`);
    }
    const root = assertSafeTraceRoot(this.root);
    const sessionDir = assertPathInsideRoot(
      root,
      join(
        root,
        'v1',
        'sessions',
        safeFileSegment(validated.meta.sessionId)
      )
    );
    const tracePath = assertPathInsideRoot(
      root,
      join(sessionDir, `${validated.meta.traceId}.trace.json`)
    );

    await mkdir(sessionDir, { recursive: true, mode: 0o700 });

    let rawCount = 0;
    for (const payload of rawPayloads) {
      const rawDir = assertPathInsideRoot(
        root,
        join(
          root,
          'v1',
          'raw',
          safeFileSegment(validated.meta.traceId)
        )
      );
      const rawPath = assertPathInsideRoot(
        root,
        join(rawDir, `${safeFileSegment(payload.callId)}.raw.json`)
      );
      await mkdir(rawDir, { recursive: true, mode: 0o700 });
      const rawDocument = {
        schemaVersion: 1,
        callId: payload.callId,
        content: payload.content,
        truncated: false
      };
      const serializedRaw = JSON.stringify(rawDocument);
      const limitedRaw =
        Buffer.byteLength(serializedRaw, 'utf8') > this.maxRawBytes
          ? {
              schemaVersion: 1,
              callId: payload.callId,
              content: truncateUtf8(serializedRaw, this.maxRawBytes - 64).text,
              truncated: true
            }
          : rawDocument;
      await writeJsonAtomic(rawPath, limitedRaw, 0o600);
      rawCount += 1;
    }

    await writeJsonAtomic(tracePath, validated, 0o600);
    return {
      tracePath,
      rawCount
    };
  }
}

function configuredRawLimit(): number {
  const configured = Number(process.env.PI_TRACE_MAX_RAW_BYTES ?? 262_144);
  return Number.isInteger(configured) && configured > 0 ? configured : 262_144;
}

async function writeJsonAtomic(
  targetPath: string,
  value: unknown,
  mode: number
): Promise<void> {
  await mkdir(dirname(targetPath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${targetPath}.tmp-${process.pid}-${randomUUID()}`;
  const handle = await open(temporaryPath, 'wx', mode);

  try {
    await handle.writeFile(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }

  try {
    await chmod(temporaryPath, mode);
    await rename(temporaryPath, targetPath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}
