import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import type {
  Call,
  CatalogWarning,
  SessionListItem,
  TraceListItem,
  TraceRecord,
  TraceView
} from '@pi-trace-visual/shared';
import {
  findTraceInvariantErrors,
  TraceRecordSchema
} from '@pi-trace-visual/shared';
import { sanitizeValue } from '../domain/redaction.js';
import { summarizeTrace } from '../domain/summary.js';
import { safeFileSegment } from '../domain/trace-builder.js';
import { assertPathInsideRoot, assertSafeTraceRoot } from './trace-root.js';

const MAX_TRACE_FILE_BYTES = 20 * 1024 * 1024;
const SAFE_RAW_REF_PATTERN =
  /^raw\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.raw\.json$/;

export interface RawPayloadData {
  callId: string;
  contentType: 'application/json' | 'text/plain';
  content: unknown;
  truncated: boolean;
  redactedFields: string[];
}

export type RawPayloadReadResult =
  | { ok: true; payload: RawPayloadData }
  | {
      ok: false;
      code:
        | 'TRACE_NOT_FOUND'
        | 'CALL_NOT_FOUND'
        | 'RAW_PAYLOAD_UNAVAILABLE'
        | 'RAW_PAYLOAD_DENIED';
    };

type RawFileReadResult =
  | { status: 'ok'; payload: RawPayloadData }
  | { status: 'unavailable' }
  | { status: 'denied' };

interface CachedTrace {
  mtimeMs: number;
  size: number;
  record: TraceRecord;
}

export interface TraceCatalogOptions {
  root: string;
}

export class TraceCatalog {
  private readonly root: string;
  private readonly cache = new Map<string, CachedTrace>();
  private warnings: CatalogWarning[] = [];

  constructor(options: TraceCatalogOptions) {
    this.root = assertSafeTraceRoot(options.root);
  }

  async scan(): Promise<void> {
    const traceRoot = assertPathInsideRoot(
      this.root,
      join(this.root, 'v1', 'sessions')
    );
    const nextCache = new Map<string, CachedTrace>();
    const warnings: CatalogWarning[] = [];

    let sessionEntries;
    try {
      sessionEntries = await readdir(traceRoot, { withFileTypes: true });
    } catch (error) {
      if (isMissingPath(error)) {
        this.cache.clear();
        this.warnings = [];
        return;
      }
      throw new Error('DATA_SOURCE_UNAVAILABLE', { cause: error });
    }

    for (const sessionEntry of sessionEntries.sort(compareDirents)) {
      if (!sessionEntry.isDirectory() || sessionEntry.isSymbolicLink()) {
        continue;
      }

      const sessionDir = assertPathInsideRoot(
        this.root,
        join(traceRoot, sessionEntry.name)
      );
      let files;
      try {
        files = await readdir(sessionDir, { withFileTypes: true });
      } catch {
        warnings.push({
          code: 'SESSION_DIRECTORY_UNREADABLE',
          file: sessionEntry.name,
          message: 'Session directory could not be read.'
        });
        continue;
      }

      for (const file of files.sort(compareDirents)) {
        if (
          !file.isFile() ||
          file.isSymbolicLink() ||
          !file.name.endsWith('.trace.json')
        ) {
          continue;
        }

        const filePath = assertPathInsideRoot(
          this.root,
          join(sessionDir, file.name)
        );
        const result = await this.readTrace(filePath);

        if (result.record) {
          nextCache.set(filePath, result.record);
        } else if (result.warning) {
          warnings.push(result.warning);
        }
      }
    }

    this.cache.clear();
    for (const [filePath, record] of nextCache) {
      this.cache.set(filePath, record);
    }
    this.warnings = warnings;
  }

  async listSessions(): Promise<SessionListItem[]> {
    await this.scan();
    const sessions = new Map<string, SessionListItem>();

    for (const cached of this.cache.values()) {
      const record = cached.record;
      const current = sessions.get(record.session.id);
      const candidate: SessionListItem = {
        id: record.session.id,
        name: record.session.name || record.session.id,
        cwdSummary: record.session.cwdSummary,
        traceCount: (current?.traceCount ?? 0) + 1,
        lastActivityAt: latestTimestamp(
          current?.lastActivityAt ?? null,
          record.trace.endedAt ?? record.trace.startedAt
        )
      };
      sessions.set(record.session.id, candidate);
    }

    return [...sessions.values()].sort((left, right) =>
      (right.lastActivityAt ?? '').localeCompare(left.lastActivityAt ?? '')
    );
  }

  async listTraces(sessionId: string): Promise<TraceListItem[] | null> {
    await this.scan();
    const records = [...this.cache.values()]
      .map((cached) => cached.record)
      .filter((record) => record.session.id === sessionId);

    if (records.length === 0) {
      return null;
    }

    return records
      .map((record) => {
        const summary = summarizeTrace(record);
        return {
          traceId: record.meta.traceId,
          startedAt: record.trace.startedAt,
          endedAt: record.trace.endedAt,
          totalDurationMs: summary.totalDurationMs,
          turnCount: summary.turnCount,
          callCount: summary.callCount,
          modelCallCount: summary.modelCallCount,
          toolCallCount: summary.toolCallCount,
          errorCount: summary.errorCount,
          mainModel: summary.mainModel,
          status: record.trace.status,
          completeness: record.trace.completeness
        } satisfies TraceListItem;
      })
      .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
  }

  async getTrace(traceId: string): Promise<TraceView | null> {
    await this.scan();
    const record = [...this.cache.values()]
      .map((cached) => cached.record)
      .find((candidate) => candidate.meta.traceId === traceId);

    return record ? toTraceView(record) : null;
  }

  async getCallRaw(
    traceId: string,
    callId: string
  ): Promise<RawPayloadReadResult> {
    await this.scan();
    const record = [...this.cache.values()]
      .map((cached) => cached.record)
      .find((candidate) => candidate.meta.traceId === traceId);
    if (!record) {
      return { ok: false, code: 'TRACE_NOT_FOUND' };
    }

    const call = record.calls.find((candidate) => candidate.id === callId);
    if (!call) {
      return { ok: false, code: 'CALL_NOT_FOUND' };
    }
    if (call.type !== 'tool' || !call.tool.rawRef) {
      return { ok: false, code: 'RAW_PAYLOAD_UNAVAILABLE' };
    }

    const payloadResult = await this.readRawPayload(traceId, call, callId);
    if (payloadResult.status === 'ok') {
      return { ok: true, payload: payloadResult.payload };
    }
    return {
      ok: false,
      code:
        payloadResult.status === 'denied'
          ? 'RAW_PAYLOAD_DENIED'
          : 'RAW_PAYLOAD_UNAVAILABLE'
    };
  }

  getWarnings(): CatalogWarning[] {
    return [...this.warnings];
  }

  private async readRawPayload(
    traceId: string,
    call: Call & { type: 'tool' },
    callId: string
  ): Promise<RawFileReadResult> {
    const rawRef = call.tool.rawRef;
    const expectedRawRef =
      `raw/${safeFileSegment(traceId)}/${safeFileSegment(callId)}.raw.json`;
    if (!rawRef || !isSafeRawRef(rawRef) || rawRef !== expectedRawRef) {
      return { status: 'denied' };
    }

    const candidate = assertPathInsideRoot(
      this.root,
      join(this.root, 'v1', rawRef)
    );
    let fileStats;
    try {
      fileStats = await lstat(candidate);
    } catch {
      return { status: 'unavailable' };
    }

    if (fileStats.isSymbolicLink() || !fileStats.isFile()) {
      return { status: 'denied' };
    }

    let realRoot: string;
    let realCandidate: string;
    try {
      realRoot = await realpath(this.root);
      realCandidate = await realpath(candidate);
    } catch {
      return { status: 'unavailable' };
    }
    const resolvedRelative = relative(realRoot, realCandidate);
    if (
      resolvedRelative.startsWith('..') ||
      isAbsolute(resolvedRelative) ||
      resolvedRelative === ''
    ) {
      return { status: 'denied' };
    }

    const maxRawBytes = configuredRawLimit();
    if (fileStats.size > maxRawBytes) {
      return {
        status: 'ok',
        payload: {
          callId,
          contentType: 'text/plain',
          content: '[RAW_PAYLOAD_EXCEEDS_LIMIT_AND_WAS_NOT_READ]',
          truncated: true,
          redactedFields: []
        }
      };
    }

    let documentValue: unknown;
    try {
      documentValue = JSON.parse(await readFile(candidate, 'utf8'));
    } catch {
      return { status: 'unavailable' };
    }
    if (!isRawDocument(documentValue) || documentValue.callId !== callId) {
      return { status: 'denied' };
    }

    const rawContent = stripRawMetadata(documentValue.content);
    const sanitized = sanitizeValue(rawContent.content, maxRawBytes);
    return {
      status: 'ok',
      payload: {
        callId,
        contentType:
          typeof sanitized.value === 'object' && sanitized.value !== null
            ? 'application/json'
            : 'text/plain',
        content: sanitized.value,
        truncated:
          documentValue.truncated ||
          rawContent.truncated ||
          sanitized.truncated,
        redactedFields: unique([
          ...rawContent.redactedFields,
          ...sanitized.redactedFields
        ])
      }
    };
  }

  private async readTrace(
    filePath: string
  ): Promise<{ record?: CachedTrace; warning?: CatalogWarning }> {
    const displayName = relative(this.root, filePath);
    let fileStats;

    try {
      fileStats = await stat(filePath);
    } catch {
      return {
        warning: {
          code: 'TRACE_FILE_UNREADABLE',
          file: displayName,
          message: 'Trace file metadata could not be read.'
        }
      };
    }

    if (fileStats.size > MAX_TRACE_FILE_BYTES) {
      return {
        warning: {
          code: 'TRACE_FILE_TOO_LARGE',
          file: displayName,
          message: 'Trace file exceeds the 20 MB safety limit.'
        }
      };
    }

    const cached = this.cache.get(filePath);
    if (
      cached &&
      cached.mtimeMs === fileStats.mtimeMs &&
      cached.size === fileStats.size
    ) {
      return { record: cached };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(filePath, 'utf8'));
    } catch {
      return {
        warning: {
          code: 'TRACE_PARSE_FAILED',
          file: displayName,
          message: 'Trace file is not valid JSON.'
        }
      };
    }

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'schemaVersion' in parsed &&
      parsed.schemaVersion !== 1
    ) {
      return {
        warning: {
          code: 'UNSUPPORTED_TRACE_VERSION',
          file: displayName,
          message: 'Trace schema version is not supported.'
        }
      };
    }

    const validation = TraceRecordSchema.safeParse(parsed);
    if (!validation.success) {
      return {
        warning: {
          code: 'TRACE_VALIDATION_FAILED',
          file: displayName,
          message: 'Trace file does not match schema version 1.'
        }
      };
    }

    const invariantErrors = findTraceInvariantErrors(validation.data);
    if (invariantErrors.length > 0) {
      return {
        warning: {
          code: 'TRACE_INVARIANT_FAILED',
          file: displayName,
          message: 'Trace file violates timing, ownership, or relation rules.'
        }
      };
    }

    return {
      record: {
        mtimeMs: fileStats.mtimeMs,
        size: fileStats.size,
        record: validation.data
      }
    };
  }
}

function toTraceView(record: TraceRecord): TraceView {
  return {
    schemaVersion: record.schemaVersion,
    traceId: record.meta.traceId,
    meta: record.meta,
    session: record.session,
    startedAt: record.trace.startedAt,
    endedAt: record.trace.endedAt,
    status: record.trace.status,
    completeness: record.trace.completeness,
    warnings: record.warnings,
    summary: summarizeTrace(record),
    turns: record.turns,
    calls: record.calls,
    relations: record.relations
  };
}

function compareDirents(
  left: { name: string },
  right: { name: string }
): number {
  return left.name.localeCompare(right.name);
}

function latestTimestamp(left: string | null, right: string): string {
  if (!left) {
    return right;
  }
  return left.localeCompare(right) >= 0 ? left : right;
}

function isMissingPath(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

function isSafeRawRef(rawRef: string): boolean {
  return (
    SAFE_RAW_REF_PATTERN.test(rawRef) &&
    !rawRef.includes('..') &&
    !rawRef.includes('\\') &&
    !isAbsolute(rawRef)
  );
}

function isRawDocument(
  value: unknown
): value is {
  schemaVersion: 1;
  callId: string;
  content: unknown;
  truncated: boolean;
} {
  return (
    typeof value === 'object' &&
    value !== null &&
    'schemaVersion' in value &&
    value.schemaVersion === 1 &&
    'callId' in value &&
    typeof value.callId === 'string' &&
    'content' in value &&
    'truncated' in value &&
    typeof value.truncated === 'boolean'
  );
}

function stripRawMetadata(content: unknown): {
  content: unknown;
  truncated: boolean;
  redactedFields: string[];
} {
  if (
    typeof content !== 'object' ||
    content === null ||
    Array.isArray(content)
  ) {
    return {
      content,
      truncated: false,
      redactedFields: []
    };
  }

  const {
    redactedFields,
    truncated,
    ...rest
  } = content as Record<string, unknown>;
  return {
    content: rest,
    truncated: truncated === true,
    redactedFields: Array.isArray(redactedFields)
      ? redactedFields.filter(
          (field): field is string => typeof field === 'string'
        )
      : []
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function configuredRawLimit(): number {
  const configured = Number(process.env.PI_TRACE_MAX_RAW_BYTES ?? 262_144);
  return Number.isInteger(configured) && configured > 0 ? configured : 262_144;
}
