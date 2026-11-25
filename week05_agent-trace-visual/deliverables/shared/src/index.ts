import { z } from 'zod';

export const CallTypeSchema = z.enum(['model', 'tool']);
export const CallStatusSchema = z.enum([
  'success',
  'failed',
  'cancelled',
  'unknown'
]);
export const TraceStatusSchema = z.enum([
  'completed',
  'cancelled',
  'failed',
  'unknown'
]);
export const CompletenessSchema = z.enum(['complete', 'partial']);
export const FirstOutputTypeSchema = z.enum([
  'thinking',
  'text',
  'tool_call',
  'unknown'
]);
export const TraceSourceSchema = z.enum(['pi-extension', 'example']);

const NonNegativeIntegerSchema = z.number().int().nonnegative();
const NullableNonNegativeIntegerSchema = NonNegativeIntegerSchema.nullable();

export const UsageSchema = z.object({
  input: NullableNonNegativeIntegerSchema,
  output: NullableNonNegativeIntegerSchema,
  totalTokens: NullableNonNegativeIntegerSchema,
  cacheRead: NullableNonNegativeIntegerSchema,
  cacheWrite: NullableNonNegativeIntegerSchema,
  reasoning: NullableNonNegativeIntegerSchema
});

export const ModelCallDetailSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  ttftMs: NullableNonNegativeIntegerSchema,
  firstOutputType: FirstOutputTypeSchema,
  generationMs: NonNegativeIntegerSchema,
  usage: UsageSchema,
  stopReason: z.string().min(1)
});

export const ToolCallDetailSchema = z.object({
  toolName: z.string().min(1).max(128),
  argumentsSummary: z.string(),
  resultSummary: z.string(),
  errorSummary: z.string().nullable(),
  rawRef: z.string().nullable()
});

const CallBaseSchema = z.object({
  id: z.string().min(1),
  traceId: z.string().min(1),
  turnId: z.string().min(1),
  name: z.string().min(1),
  parentCallId: z.string().nullable(),
  startedAt: z.string().min(1),
  durationMs: NullableNonNegativeIntegerSchema,
  status: CallStatusSchema,
  inputSummary: z.string(),
  outputSummary: z.string(),
  errorSummary: z.string().nullable()
});

export const ModelCallSchema = CallBaseSchema.extend({
  type: z.literal('model'),
  model: ModelCallDetailSchema
});

export const ToolCallSchema = CallBaseSchema.extend({
  type: z.literal('tool'),
  tool: ToolCallDetailSchema
});

export const CallSchema = z.discriminatedUnion('type', [
  ModelCallSchema,
  ToolCallSchema
]);

export const TurnSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().positive(),
  startedAt: z.string().min(1),
  endedAt: z.string().nullable(),
  durationMs: NullableNonNegativeIntegerSchema,
  status: CallStatusSchema,
  callIds: z.array(z.string().min(1))
});

export const TraceRelationSchema = z.object({
  kind: z.enum(['parallel', 'parent-child']),
  callIds: z.array(z.string().min(1)).min(2),
  evidence: z.enum(['time-overlap', 'nestedCalls', 'event-correlation'])
});

export const CaptureWarningSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(['info', 'warning', 'error']),
  message: z.string().min(1),
  occurredAt: z.string().min(1)
});

export const TraceSummarySchema = z.object({
  totalDurationMs: NullableNonNegativeIntegerSchema,
  turnCount: NonNegativeIntegerSchema,
  callCount: NonNegativeIntegerSchema,
  modelCallCount: NonNegativeIntegerSchema,
  toolCallCount: NonNegativeIntegerSchema,
  errorCount: NonNegativeIntegerSchema,
  mainModel: z.string().nullable()
});

export const TraceRecordSchema = z.object({
  schemaVersion: z.literal(1),
  meta: z.object({
    traceId: z.string().min(1),
    sessionId: z.string().min(1),
    piVersion: z.string().min(1),
    source: TraceSourceSchema,
    createdAt: z.string().min(1),
    timeZone: z.string().min(1)
  }),
  session: z.object({
    id: z.string().min(1),
    name: z.string(),
    cwdSummary: z.string(),
    startedAt: z.string().min(1),
    branch: z.literal('active')
  }),
  trace: z.object({
    id: z.string().min(1),
    startedAt: z.string().min(1),
    endedAt: z.string().nullable(),
    durationMs: NullableNonNegativeIntegerSchema,
    status: TraceStatusSchema,
    completeness: CompletenessSchema
  }),
  turns: z.array(TurnSchema),
  calls: z.array(CallSchema),
  relations: z.array(TraceRelationSchema),
  warnings: z.array(CaptureWarningSchema)
});

export const TraceViewSchema = z.object({
  schemaVersion: z.literal(1),
  traceId: z.string().min(1),
  isExample: z.boolean().optional(),
  meta: z.object({
    traceId: z.string().min(1),
    sessionId: z.string().min(1),
    piVersion: z.string().min(1),
    source: TraceSourceSchema,
    createdAt: z.string().min(1),
    timeZone: z.string().min(1)
  }),
  session: z.object({
    id: z.string().min(1),
    name: z.string(),
    cwdSummary: z.string(),
    startedAt: z.string().min(1),
    branch: z.literal('active')
  }),
  startedAt: z.string().min(1),
  endedAt: z.string().nullable(),
  status: TraceStatusSchema,
  completeness: CompletenessSchema,
  warnings: z.array(CaptureWarningSchema),
  summary: TraceSummarySchema,
  turns: z.array(TurnSchema),
  calls: z.array(CallSchema),
  relations: z.array(TraceRelationSchema)
});

export const WorkspaceSchema = z.object({
  id: z.literal('local'),
  name: z.string().min(1),
  sourceType: z.literal('filesystem'),
  readOnly: z.literal(true)
});

export const SessionListItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  cwdSummary: z.string(),
  traceCount: NonNegativeIntegerSchema,
  lastActivityAt: z.string().nullable()
});

export const TraceListItemSchema = z.object({
  traceId: z.string().min(1),
  startedAt: z.string().min(1),
  endedAt: z.string().nullable(),
  totalDurationMs: NullableNonNegativeIntegerSchema,
  turnCount: NonNegativeIntegerSchema,
  callCount: NonNegativeIntegerSchema,
  modelCallCount: NonNegativeIntegerSchema,
  toolCallCount: NonNegativeIntegerSchema,
  errorCount: NonNegativeIntegerSchema,
  mainModel: z.string().nullable(),
  status: TraceStatusSchema,
  completeness: CompletenessSchema
});

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.record(z.string(), z.unknown()).optional(),
    requestId: z.string().min(1)
  })
});

export const CatalogWarningSchema = z.object({
  code: z.string().min(1),
  file: z.string().min(1),
  message: z.string().min(1)
});

export type CallType = z.infer<typeof CallTypeSchema>;
export type CallStatus = z.infer<typeof CallStatusSchema>;
export type TraceStatus = z.infer<typeof TraceStatusSchema>;
export type Completeness = z.infer<typeof CompletenessSchema>;
export type FirstOutputType = z.infer<typeof FirstOutputTypeSchema>;
export type Usage = z.infer<typeof UsageSchema>;
export type Call = z.infer<typeof CallSchema>;
export type ModelCall = z.infer<typeof ModelCallSchema>;
export type ToolCall = z.infer<typeof ToolCallSchema>;
export type Turn = z.infer<typeof TurnSchema>;
export type TraceRecord = z.infer<typeof TraceRecordSchema>;
export type TraceView = z.infer<typeof TraceViewSchema>;
export type TraceSummary = z.infer<typeof TraceSummarySchema>;
export type TraceRelation = z.infer<typeof TraceRelationSchema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
export type SessionListItem = z.infer<typeof SessionListItemSchema>;
export type TraceListItem = z.infer<typeof TraceListItemSchema>;
export type CatalogWarning = z.infer<typeof CatalogWarningSchema>;

export function findTraceInvariantErrors(record: TraceRecord): string[] {
  const errors: string[] = [];
  const startedAt = Date.parse(record.trace.startedAt);
  const endedAt = record.trace.endedAt
    ? Date.parse(record.trace.endedAt)
    : null;

  if (
    record.trace.endedAt !== null &&
    (!Number.isFinite(startedAt) ||
      !Number.isFinite(endedAt) ||
      (endedAt ?? 0) < startedAt)
  ) {
    errors.push('TRACE_TIME_RANGE_INVALID');
  }

  const turnIds = new Set(record.turns.map((turn) => turn.id));
  const callIds = new Set(record.calls.map((call) => call.id));

  for (const call of record.calls) {
    if (!turnIds.has(call.turnId)) {
      errors.push(`CALL_TURN_MISSING:${call.id}`);
    }
    if (call.traceId !== record.trace.id) {
      errors.push(`CALL_TRACE_MISMATCH:${call.id}`);
    }
    if (call.type === 'model') {
      if (
        call.model.ttftMs !== null &&
        call.model.ttftMs > call.model.generationMs
      ) {
        errors.push(`TTFT_EXCEEDS_GENERATION:${call.id}`);
      }
      if (
        call.model.firstOutputType !== 'unknown' &&
        call.model.ttftMs === null
      ) {
        errors.push(`TTFT_UNKNOWN_REQUIRED:${call.id}`);
      }
    }
    if (call.parentCallId && !callIds.has(call.parentCallId)) {
      errors.push(`PARENT_CALL_MISSING:${call.id}`);
    }
  }

  for (const relation of record.relations) {
    for (const callId of relation.callIds) {
      if (!callIds.has(callId)) {
        errors.push(`RELATION_CALL_MISSING:${callId}`);
      }
    }
  }

  return errors;
}
