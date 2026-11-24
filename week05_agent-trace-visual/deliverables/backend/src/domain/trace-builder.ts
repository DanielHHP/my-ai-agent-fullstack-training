import { createHash, randomUUID } from 'node:crypto';
import type {
  Call,
  CallStatus,
  ModelCall,
  FirstOutputType,
  ToolCall,
  TraceRecord,
  TraceRelation,
  Turn,
  Usage
} from '@pi-trace-visual/shared';
import { TraceRecordSchema } from '@pi-trace-visual/shared';
import { type Clock, systemClock } from './clock.js';
import { sanitizeValue, summarizeValue } from './redaction.js';

const PARTIAL_DATA_WARNING_CODES = new Set([
  'CAPTURE_ERROR',
  'MODEL_CALL_NOT_FINALIZED',
  'MODEL_CALL_START_MISSING',
  'TOOL_CALL_NOT_FINALIZED',
  'TOOL_CALL_START_MISSING',
  'TRACE_NOT_SETTLED',
  'TURN_END_MISSING'
]);

export interface TraceBuilderOptions {
  sessionId: string;
  sessionName: string;
  sessionStartedAt: string;
  cwd: string;
  piVersion: string;
  clock?: Clock;
}

export interface RawPayload {
  callId: string;
  content: unknown;
}

export interface TraceBuildResult {
  record: TraceRecord;
  rawPayloads: RawPayload[];
}

export interface ModelFinishInput {
  provider: string;
  model: string;
  usage: Usage;
  stopReason: string;
  status: CallStatus;
  outputSummary: string;
  errorSummary: string | null;
}

interface PendingModelCall {
  id: string;
  turnId: string;
  startedAtMs: number;
  startedMono: number;
  provider: string;
  model: string;
  ttftMs: number | null;
  firstOutputType: FirstOutputType;
}

interface PendingToolCall {
  id: string;
  turnId: string;
  name: string;
  parentCallId: string | null;
  startedAtMs: number;
  startedMono: number;
  arguments: unknown;
  argumentsSummary: string;
}

interface ActiveTurn {
  id: string;
  index: number;
  startedAtMs: number;
  startedMono: number;
}

interface ClosedTurn {
  id: string;
  index: number;
  startedAtMs: number;
  endedAtMs: number;
  durationMs: number;
  status: CallStatus;
}

export function safeFileSegment(value: string): string {
  const clean = value.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  const hash = createHash('sha256').update(value).digest('hex').slice(0, 12);
  return `${clean || 'item'}-${hash}`;
}

function isoAt(ms: number): string {
  return new Date(ms).toISOString();
}

function elapsedMs(startedMono: number, currentMono: number): number {
  return Math.max(0, Math.round(currentMono - startedMono));
}

function normalizeUsage(value: Usage): Usage {
  return {
    input: value.input ?? null,
    output: value.output ?? null,
    totalTokens: value.totalTokens ?? null,
    cacheRead: value.cacheRead ?? null,
    cacheWrite: value.cacheWrite ?? null,
    reasoning: value.reasoning ?? null
  };
}

export class TraceBuilder {
  private readonly clock: Clock;
  private readonly traceId = randomUUID();
  private readonly startedAtMs: number;
  private readonly startedMono: number;
  private readonly calls: Call[] = [];
  private readonly closedTurns: ClosedTurn[] = [];
  private readonly rawPayloads = new Map<string, unknown>();
  private readonly warnings: TraceRecord['warnings'] = [];
  private activeTurn: ActiveTurn | null = null;
  private pendingModelCall: PendingModelCall | null = null;
  private readonly pendingToolCalls = new Map<string, PendingToolCall>();
  private pendingInputSummary = '';
  private finalized: TraceBuildResult | null = null;
  private turnSequence = 0;
  private modelSequence = 0;

  constructor(
    private readonly options: TraceBuilderOptions
  ) {
    this.clock = options.clock ?? systemClock;
    this.startedAtMs = this.clock.wallNow();
    this.startedMono = this.clock.monotonicNow();
  }

  get currentTraceId(): string {
    return this.traceId;
  }

  setSessionName(name: string): void {
    if (name.trim()) {
      this.options.sessionName = name.trim();
    }
  }

  setPendingInputSummary(summary: string): void {
    this.pendingInputSummary = summarizeValue(summary).text;
  }

  addWarning(
    code: string,
    message: string,
    severity: 'info' | 'warning' | 'error' = 'warning'
  ): void {
    this.warnings.push({
      code,
      severity,
      message,
      occurredAt: isoAt(this.clock.wallNow())
    });
  }

  startTurn(turnIndex: number): void {
    if (this.activeTurn) {
      this.closeTurn('unknown', 'TURN_END_MISSING');
    }

    this.turnSequence += 1;
    this.activeTurn = {
      id: `turn-${turnIndex}`,
      index: turnIndex,
      startedAtMs: this.clock.wallNow(),
      startedMono: this.clock.monotonicNow()
    };
  }

  beginModelCall(provider: string, model: string): void {
    const turn = this.ensureTurn();

    if (this.pendingModelCall) {
      this.addWarning(
        'MODEL_CALL_NOT_FINALIZED',
        'A previous model call ended without a final assistant message and was omitted.'
      );
      this.pendingModelCall = null;
    }

    this.modelSequence += 1;
    this.pendingModelCall = {
      id: `model-${turn.index}-${this.modelSequence}`,
      turnId: turn.id,
      startedAtMs: this.clock.wallNow(),
      startedMono: this.clock.monotonicNow(),
      provider,
      model,
      ttftMs: null,
      firstOutputType: 'unknown'
    };
  }

  observeModelOutput(type: FirstOutputType): void {
    const call = this.pendingModelCall;
    if (!call || call.ttftMs !== null) {
      return;
    }

    call.ttftMs = elapsedMs(call.startedMono, this.clock.monotonicNow());
    call.firstOutputType = type;
  }

  finishModelCall(input: ModelFinishInput): ModelCall | null {
    const pending = this.pendingModelCall;
    if (!pending) {
      this.addWarning(
        'MODEL_CALL_START_MISSING',
        'An assistant message ended without a matching model request start.'
      );
      return null;
    }

    const generationMs = Math.max(
      0,
      Math.round(this.clock.monotonicNow() - pending.startedMono)
    );
    const usage = normalizeUsage(input.usage);
    const call: ModelCall = {
      id: pending.id,
      traceId: this.traceId,
      turnId: pending.turnId,
      type: 'model',
      name: input.model || pending.model,
      parentCallId: null,
      startedAt: isoAt(pending.startedAtMs),
      durationMs: generationMs,
      status: input.status,
      inputSummary:
        this.pendingInputSummary || `Model request for ${pending.turnId}`,
      outputSummary: summarizeValue(input.outputSummary).text,
      errorSummary: input.errorSummary
        ? summarizeValue(input.errorSummary).text
        : null,
      model: {
        provider: input.provider || pending.provider,
        model: input.model || pending.model,
        ttftMs: pending.ttftMs,
        firstOutputType: pending.firstOutputType,
        generationMs,
        usage,
        stopReason: input.stopReason || 'unknown'
      }
    };

    this.calls.push(call);
    this.pendingModelCall = null;
    return call;
  }

  beginToolCall(
    toolCallId: string,
    toolName: string,
    argumentsValue: unknown,
    parentCallId?: string
  ): void {
    const turn = this.ensureTurn();
    if (this.pendingToolCalls.has(toolCallId)) {
      this.addWarning(
        'TOOL_CALL_DUPLICATE',
        `Duplicate tool start for ${toolName}; the later start was ignored.`
      );
      return;
    }

    this.pendingToolCalls.set(toolCallId, {
      id: toolCallId,
      turnId: turn.id,
      name: toolName,
      parentCallId: parentCallId ?? null,
      startedAtMs: this.clock.wallNow(),
      startedMono: this.clock.monotonicNow(),
      arguments: argumentsValue,
      argumentsSummary: summarizeValue(argumentsValue).text
    });
    this.rawPayloads.set(toolCallId, { arguments: argumentsValue });
  }

  finishToolCall(
    toolCallId: string,
    result: unknown,
    isError: boolean,
    durationMs?: number
  ): ToolCall | null {
    const pending = this.pendingToolCalls.get(toolCallId);
    if (!pending) {
      this.addWarning(
        'TOOL_CALL_START_MISSING',
        'A tool result ended without a matching tool execution start.'
      );
      return null;
    }

    const duration = Math.max(
      0,
      Math.round(
        durationMs ?? this.clock.monotonicNow() - pending.startedMono
      )
    );
    const resultSummary = summarizeValue(result);
    const raw = sanitizeRawPayload(pending.arguments, result);
    const call: ToolCall = {
      id: pending.id,
      traceId: this.traceId,
      turnId: pending.turnId,
      type: 'tool',
      name: pending.name,
      parentCallId: pending.parentCallId,
      startedAt: isoAt(pending.startedAtMs),
      durationMs: duration,
      status: isError ? 'failed' : 'success',
      inputSummary: pending.argumentsSummary,
      outputSummary: resultSummary.text,
      errorSummary: isError ? resultSummary.text : null,
      tool: {
        toolName: pending.name,
        argumentsSummary: pending.argumentsSummary,
        resultSummary: resultSummary.text,
        errorSummary: isError ? resultSummary.text : null,
        rawRef: raw
          ? `raw/${safeFileSegment(this.traceId)}/${safeFileSegment(pending.id)}.raw.json`
          : null
      }
    };

    this.calls.push(call);
    this.pendingToolCalls.delete(toolCallId);
    this.rawPayloads.set(toolCallId, raw);
    return call;
  }

  endTurn(turnIndex: number, status: CallStatus = 'success'): void {
    if (!this.activeTurn || this.activeTurn.index !== turnIndex) {
      this.addWarning(
        'TURN_END_MISMATCH',
        `Turn ${turnIndex} ended without a matching active turn.`
      );
      return;
    }

    this.closeTurn(status);
  }

  finish(options: {
    settled: boolean;
    aborted?: boolean;
  }): TraceBuildResult {
    if (this.finalized) {
      return this.finalized;
    }

    if (!options.settled) {
      this.addWarning(
        'TRACE_NOT_SETTLED',
        'Session shut down before the agent settled; the trace is partial.'
      );
    }

    if (this.pendingModelCall) {
      this.addWarning(
        'MODEL_CALL_NOT_FINALIZED',
        'An unfinished model call was omitted from persistent data.'
      );
      this.pendingModelCall = null;
    }

    if (this.pendingToolCalls.size > 0) {
      this.addWarning(
        'TOOL_CALL_NOT_FINALIZED',
        'One or more unfinished tool calls were omitted from persistent data.'
      );
      this.pendingToolCalls.clear();
    }

    if (this.activeTurn) {
      this.closeTurn(options.aborted ? 'cancelled' : 'unknown');
      this.addWarning(
        'TURN_END_MISSING',
        'The final turn had no turn_end event and was closed at trace completion.'
      );
    }

    const endedAtMs = this.clock.wallNow();
    const durationMs = Math.max(
      0,
      Math.round(this.clock.monotonicNow() - this.startedMono)
    );
    const turns = this.materializeTurns();
    const calls = [...this.calls].sort(compareCalls);
    const warnings = [...this.warnings];
    const partial = warnings.some((warning) =>
      PARTIAL_DATA_WARNING_CODES.has(warning.code)
    );
    const status = options.aborted
      ? 'cancelled'
      : partial
        ? 'unknown'
        : 'completed';

    const record = TraceRecordSchema.parse({
      schemaVersion: 1,
      meta: {
        traceId: this.traceId,
        sessionId: this.options.sessionId,
        piVersion: this.options.piVersion,
        source: 'pi-extension',
        createdAt: isoAt(endedAtMs),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
      },
      session: {
        id: this.options.sessionId,
        name: this.options.sessionName,
        cwdSummary: summarizeValue(this.options.cwd).text,
        startedAt: this.options.sessionStartedAt,
        branch: 'active'
      },
      trace: {
        id: this.traceId,
        startedAt: isoAt(this.startedAtMs),
        endedAt: isoAt(endedAtMs),
        durationMs,
        status,
        completeness: partial ? 'partial' : 'complete'
      },
      turns,
      calls,
      relations: this.buildRelations(calls),
      warnings
    });

    this.finalized = {
      record,
      rawPayloads: [...this.rawPayloads.entries()].map(([callId, content]) => ({
        callId,
        content
      }))
    };
    return this.finalized;
  }

  private ensureTurn(): ActiveTurn {
    if (!this.activeTurn) {
      this.startTurn(this.turnSequence + 1);
    }
    return this.activeTurn as ActiveTurn;
  }

  private closeTurn(status: CallStatus, warningCode?: string): void {
    const active = this.activeTurn as ActiveTurn;
    const endedAtMs = this.clock.wallNow();
    const durationMs = Math.max(
      0,
      Math.round(this.clock.monotonicNow() - active.startedMono)
    );

    if (warningCode) {
      this.addWarning(warningCode, `Turn ${active.index} was closed without an end event.`);
    }

    this.closedTurns.push({
      id: active.id,
      index: active.index,
      startedAtMs: active.startedAtMs,
      endedAtMs,
      durationMs,
      status
    });
    this.activeTurn = null;
  }

  private materializeTurns(): Turn[] {
    return [...this.closedTurns]
      .sort((left, right) => left.index - right.index)
      .map((turn) => ({
        id: turn.id,
        index: turn.index,
        startedAt: isoAt(turn.startedAtMs),
        endedAt: isoAt(turn.endedAtMs),
        durationMs: turn.durationMs,
        status: turn.status,
        callIds: this.calls
          .filter((call) => call.turnId === turn.id)
          .sort(compareCalls)
          .map((call) => call.id)
      }));
  }

  private buildRelations(calls: Call[]): TraceRelation[] {
    const relations = new Map<string, TraceRelation>();

    for (const call of calls) {
      if (
        call.parentCallId &&
        calls.some((candidate) => candidate.id === call.parentCallId)
      ) {
        const key = `parent:${call.parentCallId}:${call.id}`;
        relations.set(key, {
          kind: 'parent-child',
          callIds: [call.parentCallId, call.id],
          evidence: 'nestedCalls'
        });
      }
    }

    const tools = calls.filter((call): call is ToolCall => call.type === 'tool');
    for (let leftIndex = 0; leftIndex < tools.length; leftIndex += 1) {
      const left = tools[leftIndex];
      if (!left?.durationMs) {
        continue;
      }
      const leftStart = parseCallStart(left.startedAt);

      for (
        let rightIndex = leftIndex + 1;
        rightIndex < tools.length;
        rightIndex += 1
      ) {
        const right = tools[rightIndex];
        if (!right?.durationMs || right.turnId !== left.turnId) {
          continue;
        }
        const rightStart = parseCallStart(right.startedAt);
        const overlaps =
          leftStart < rightStart + right.durationMs &&
          rightStart < leftStart + left.durationMs;

        if (overlaps) {
          relations.set(`parallel:${left.id}:${right.id}`, {
            kind: 'parallel',
            callIds: [left.id, right.id],
            evidence: 'time-overlap'
          });
        }
      }
    }

    return [...relations.values()];
  }
}

function sanitizeRawPayload(argumentsValue: unknown, result: unknown): unknown {
  const args = sanitizeValue(argumentsValue, 128_000);
  const resultValue = sanitizeValue(result, 128_000);
  return {
    arguments: args.value,
    result: resultValue.value,
    redactedFields: [...args.redactedFields, ...resultValue.redactedFields],
    truncated: args.truncated || resultValue.truncated
  };
}

function compareCalls(left: Call, right: Call): number {
  const leftStarted = parseCallStart(left.startedAt);
  const rightStarted = parseCallStart(right.startedAt);
  if (leftStarted !== rightStarted) {
    return leftStarted - rightStarted;
  }
  if (left.type !== right.type) {
    return left.type === 'model' ? -1 : 1;
  }
  return left.id.localeCompare(right.id);
}

function parseCallStart(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
