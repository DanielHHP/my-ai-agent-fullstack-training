import { createHash } from 'node:crypto';
import {
  readFile,
  stat
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataRoot = path.join(root, 'v1');
const traceRelativePath = path.join(
  'v1',
  'sessions',
  '01a2103a-a9f6-7408-98d4-ba6850baf768-b3df6210bfa8',
  'a4705792-0a85-44da-9285-25b111a6a470.trace.json'
);
const tracePath = path.join(root, traceRelativePath);
const sensitivePattern =
  /(api[_-]?key|authorization|bearer\s+[a-z0-9._-]+|password|secret|private[_-]?key|BEGIN [A-Z ]*PRIVATE KEY|auth\.json|\/Users\/|\/home\/)/i;

const traceText = await readFile(tracePath, 'utf8');
const trace = JSON.parse(traceText);

assert(trace.schemaVersion === 1, 'schemaVersion must be 1');
assert(trace.meta?.source === 'pi-extension', 'source must be pi-extension');
assert(trace.trace?.durationMs > 0, 'trace duration must be positive');
assert(trace.turns?.length === 6, 'manual evidence must contain 6 Turns');
assert(trace.calls?.length === 17, 'manual evidence must contain 17 Calls');
assert(
  trace.calls.filter((call) => call.type === 'model').length === 6,
  'manual evidence must contain 6 model calls'
);
assert(
  trace.calls.filter((call) => call.type === 'tool').length === 11,
  'manual evidence must contain 11 tool calls'
);
assert(
  trace.relations?.filter((relation) => relation.kind === 'parallel').length ===
    16,
  'manual evidence must contain 16 parallel relations'
);

const turnIds = new Set(trace.turns.map((turn) => turn.id));
const turns = [...trace.turns].sort(
  (left, right) => Date.parse(left.startedAt) - Date.parse(right.startedAt)
);
const calls = [...trace.calls].sort(
  (left, right) => Date.parse(left.startedAt) - Date.parse(right.startedAt)
);

assert(new Set(turns.map((turn) => turn.index)).size === turns.length, 'Turn indexes must be unique');
for (const turn of turns) {
  assert(Number.isInteger(turn.index) && turn.index > 0, `${turn.id}: invalid index`);
  assert(Date.parse(turn.startedAt) <= Date.parse(turn.endedAt), `${turn.id}: invalid range`);
  assert(turn.durationMs >= 0, `${turn.id}: invalid duration`);
}

for (const call of calls) {
  assert(turnIds.has(call.turnId), `${call.id}: unknown Turn`);
  assert(Number.isFinite(Date.parse(call.startedAt)), `${call.id}: invalid startedAt`);
  assert(Number.isFinite(call.durationMs) && call.durationMs >= 0, `${call.id}: invalid duration`);
  assert(hasContent(call), `${call.id}: content summaries are missing`);
}

for (const turn of turns) {
  const turnCalls = calls.filter((call) => call.turnId === turn.id);
  for (const call of turnCalls) {
    const startedAt = Date.parse(call.startedAt);
    assert(
      startedAt >= Date.parse(turn.startedAt) &&
        startedAt <= Date.parse(turn.endedAt),
      `${call.id}: start is outside ${turn.id}`
    );
    assert(
      startedAt + call.durationMs <= Date.parse(turn.endedAt) + 5,
      `${call.id}: end exceeds ${turn.id}`
    );
  }
}

for (let index = 1; index < turns.length; index += 1) {
  assert(
    Date.parse(turns[index - 1].endedAt) <= Date.parse(turns[index].startedAt),
    'Turns overlap unexpectedly'
  );
}

const firstTurnCalls = calls.filter((call) => call.turnId === turns[0].id);
assert(
  firstTurnCalls[0]?.type === 'model' &&
    firstTurnCalls.some((call) => call.type === 'tool'),
  'first Turn must contain model then tool calls'
);
assert(
  Date.parse(firstTurnCalls[0].startedAt) <=
    Date.parse(firstTurnCalls.find((call) => call.type === 'tool').startedAt),
  'tool call must start after the triggering model call'
);

const rawCalls = calls.filter((call) => call.tool?.rawRef);
assert(rawCalls.length === 11, 'manual evidence must contain 11 raw files');
let rawText = '';
for (const rawCall of rawCalls) {
  const rawRelativePath = rawCall.tool.rawRef;
  assert(
    !path.isAbsolute(rawRelativePath) && !rawRelativePath.includes('..'),
    `${rawCall.id}: rawRef must be a safe relative path`
  );
  const rawPath = path.resolve(dataRoot, rawRelativePath);
  assert(
    rawPath.startsWith(`${path.resolve(dataRoot)}${path.sep}`),
    `${rawCall.id}: rawRef escaped the trace root`
  );
  const rawStat = await stat(rawPath);
  assert(rawStat.isFile(), `${rawCall.id}: rawRef must reference a file`);
  const currentRawText = await readFile(rawPath, 'utf8');
  const raw = JSON.parse(currentRawText);
  assert(raw.callId === rawCall.id, `${rawCall.id}: raw callId mismatch`);
  rawText += currentRawText;
}

assert(!sensitivePattern.test(traceText), 'trace contains a sensitive pattern');
assert(!sensitivePattern.test(rawText), 'raw contains a sensitive pattern');

const result = {
  traceId: trace.meta.traceId,
  piVersion: trace.meta.piVersion,
  totalDurationMs: trace.trace.durationMs,
  turnCount: trace.turns.length,
  callCount: trace.calls.length,
  modelCallCount: trace.calls.filter((call) => call.type === 'model').length,
  toolCallCount: trace.calls.filter((call) => call.type === 'tool').length,
  rawFileCount: rawCalls.length,
  parallelRelationCount: trace.relations.filter(
    (relation) => relation.kind === 'parallel'
  ).length,
  calls: calls.map((call) => ({
    id: call.id,
    type: call.type,
    name: call.name,
    startedAt: call.startedAt,
    durationMs: call.durationMs
  })),
  checksums: {
    trace: sha256(traceText),
    rawFiles: sha256(rawText)
  }
};

console.log('Trace verification passed');
console.log(JSON.stringify(result, null, 2));

function hasContent(call) {
  return [
    call.inputSummary,
    call.outputSummary,
    call.errorSummary,
    call.tool?.argumentsSummary,
    call.tool?.resultSummary,
    call.tool?.errorSummary
  ].some((value) => typeof value === 'string' && value.trim().length > 0);
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
