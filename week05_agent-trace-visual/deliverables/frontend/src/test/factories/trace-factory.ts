import type {
  Call,
  CallStatus,
  TraceSummary,
  TraceView,
  Turn
} from '@pi-trace-visual/shared';

const TRACE_START = '2026-01-01T00:00:00.000Z';
const TRACE_END = '2026-01-01T00:01:00.000Z';

function at(offsetMs: number): string {
  return new Date(Date.parse(TRACE_START) + offsetMs).toISOString();
}

export function makeModelCall(options: {
  id: string;
  turnId: string;
  startMs: number;
  durationMs: number;
  model?: string;
  provider?: string;
  ttftMs?: number | null;
  firstOutputType?: 'thinking' | 'text' | 'tool_call' | 'unknown';
  status?: CallStatus;
  parentCallId?: string | null;
  inputSummary?: string;
  outputSummary?: string;
}): Call {
  return {
    id: options.id,
    traceId: 'trace-test',
    turnId: options.turnId,
    name: options.model ?? 'model-a',
    parentCallId: options.parentCallId ?? null,
    startedAt: at(options.startMs),
    durationMs: options.durationMs,
    status: options.status ?? 'success',
    inputSummary: options.inputSummary ?? '',
    outputSummary: options.outputSummary ?? '',
    errorSummary: options.status === 'failed' ? 'failed' : null,
    type: 'model',
    model: {
      provider: options.provider ?? 'test-provider',
      model: options.model ?? 'model-a',
      ttftMs:
        options.ttftMs === undefined
          ? Math.min(100, options.durationMs)
          : options.ttftMs,
      firstOutputType: options.firstOutputType ?? 'text',
      generationMs: options.durationMs,
      usage: {
        input: 10,
        output: 20,
        totalTokens: 30,
        cacheRead: null,
        cacheWrite: null,
        reasoning: null
      },
      stopReason: 'stop'
    }
  };
}

export function makeToolCall(options: {
  id: string;
  turnId: string;
  startMs: number;
  durationMs: number;
  name?: string;
  status?: CallStatus;
  parentCallId?: string | null;
  argumentsSummary?: string;
  resultSummary?: string;
  errorSummary?: string | null;
  rawRef?: string | null;
}): Call {
  return {
    id: options.id,
    traceId: 'trace-test',
    turnId: options.turnId,
    name: options.name ?? 'read',
    parentCallId: options.parentCallId ?? null,
    startedAt: at(options.startMs),
    durationMs: options.durationMs,
    status: options.status ?? 'success',
    inputSummary: options.argumentsSummary ?? '',
    outputSummary: options.resultSummary ?? '',
    errorSummary:
      options.errorSummary ??
      (options.status === 'failed' ? 'failed' : null),
    type: 'tool',
    tool: {
      toolName: options.name ?? 'read',
      argumentsSummary: options.argumentsSummary ?? '',
      resultSummary: options.resultSummary ?? '',
      errorSummary:
        options.errorSummary ??
        (options.status === 'failed' ? 'failed' : null),
      rawRef: options.rawRef ?? null
    }
  };
}

export function makeTurn(options: {
  id: string;
  index: number;
  startMs: number;
  durationMs: number;
  callIds: string[];
  status?: CallStatus;
}): Turn {
  return {
    id: options.id,
    index: options.index,
    startedAt: at(options.startMs),
    endedAt: at(options.startMs + options.durationMs),
    durationMs: options.durationMs,
    status: options.status ?? 'success',
    callIds: options.callIds
  };
}

export function createTraceFixture(options: {
  turns: Turn[];
  calls: Call[];
  completeness?: TraceView['completeness'];
  startedAt?: string;
  endedAt?: string | null;
  summary?: Partial<TraceSummary>;
  relations?: TraceView['relations'];
}): TraceView {
  const modelCallCount = options.calls.filter(
    (call) => call.type === 'model'
  ).length;
  const mainModel =
    options.calls.find((call) => call.type === 'model')?.name ?? null;
  return {
    schemaVersion: 1,
    traceId: 'trace-test',
    meta: {
      traceId: 'trace-test',
      sessionId: 'session-1',
      piVersion: '1.5.2',
      source: 'pi-extension',
      createdAt: TRACE_START,
      timeZone: 'Asia/Shanghai'
    },
    session: {
      id: 'session-1',
      name: 'Test session',
      cwdSummary: '<workspace>',
      startedAt: TRACE_START,
      branch: 'active'
    },
    startedAt: options.startedAt ?? TRACE_START,
    endedAt: options.endedAt === undefined ? TRACE_END : options.endedAt,
    status: 'completed',
    completeness: options.completeness ?? 'complete',
    warnings: [],
    summary: {
      totalDurationMs: 60_000,
      turnCount: options.turns.length,
      callCount: options.calls.length,
      modelCallCount,
      toolCallCount: options.calls.length - modelCallCount,
      errorCount: options.calls.filter((call) => call.status === 'failed')
        .length,
      mainModel,
      ...options.summary
    },
    turns: options.turns,
    calls: options.calls,
    relations: options.relations ?? []
  };
}

export function createParallelTrace(): TraceView {
  const calls = [
    makeModelCall({
      id: 'model-1',
      turnId: 'turn-1',
      startMs: 0,
      durationMs: 1_000,
      model: 'model-a'
    }),
    makeToolCall({
      id: 'tool-1',
      turnId: 'turn-1',
      startMs: 250,
      durationMs: 300,
      parentCallId: 'model-1'
    }),
    makeToolCall({
      id: 'tool-2',
      turnId: 'turn-1',
      startMs: 400,
      durationMs: 350,
      status: 'failed'
    }),
    makeModelCall({
      id: 'model-2',
      turnId: 'turn-2',
      startMs: 2_000,
      durationMs: 1_500,
      model: 'model-b'
    }),
    makeToolCall({
      id: 'tool-3',
      turnId: 'turn-2',
      startMs: 3_700,
      durationMs: 100
    })
  ];

  return createTraceFixture({
    turns: [
      makeTurn({
        id: 'turn-1',
        index: 1,
        startMs: 0,
        durationMs: 1_500,
        callIds: ['model-1', 'tool-1', 'tool-2']
      }),
      makeTurn({
        id: 'turn-2',
        index: 2,
        startMs: 2_000,
        durationMs: 1_800,
        callIds: ['model-2', 'tool-3']
      })
    ],
    calls,
    endedAt: at(4_000),
    summary: {
      totalDurationMs: 4_000,
      mainModel: 'model-b'
    }
  });
}

export function createLargeTrace(): TraceView {
  const turns: Turn[] = [];
  const calls: Call[] = [];

  for (let turnIndex = 1; turnIndex <= 50; turnIndex += 1) {
    const turnStart = (turnIndex - 1) * 1_000;
    const turnCallIds: string[] = [];
    for (let callIndex = 0; callIndex < 10; callIndex += 1) {
      const callId =
        callIndex % 2 === 0
          ? `model-${turnIndex}-${callIndex}`
          : `tool-${turnIndex}-${callIndex}`;
      turnCallIds.push(callId);
      const common = {
        id: callId,
        turnId: `turn-${turnIndex}`,
        startMs: turnStart + callIndex * 20,
        durationMs: 90
      };
      calls.push(
        callIndex % 2 === 0
          ? makeModelCall({
              ...common,
              model: `model-${turnIndex % 3}`
            })
          : makeToolCall(common)
      );
    }
    turns.push(
      makeTurn({
        id: `turn-${turnIndex}`,
        index: turnIndex,
        startMs: turnStart,
        durationMs: 950,
        callIds: turnCallIds
      })
    );
  }

  return createTraceFixture({
    turns,
    calls,
    endedAt: at(50_000),
    summary: {
      totalDurationMs: 50_000,
      mainModel: 'model-0'
    }
  });
}

export function createTraceWithCallCount(callCount: number): TraceView {
  const turns: Turn[] = [];
  const calls: Call[] = [];
  const callsPerTurn = 20;

  for (let index = 0; index < callCount; index += 1) {
    const turnIndex = Math.floor(index / callsPerTurn) + 1;
    const callId = `call-${index}`;
    if (!turns[turnIndex - 1]) {
      turns[turnIndex - 1] = makeTurn({
        id: `turn-${turnIndex}`,
        index: turnIndex,
        startMs: (turnIndex - 1) * 1_000,
        durationMs: 900,
        callIds: []
      });
    }
    turns[turnIndex - 1]?.callIds.push(callId);
    const common = {
      id: callId,
      turnId: `turn-${turnIndex}`,
      startMs: (turnIndex - 1) * 1_000 + (index % callsPerTurn) * 15,
      durationMs: 100
    };
    calls.push(
      index % 2 === 0
        ? makeModelCall(common)
        : makeToolCall({
            ...common,
            name: 'read',
            argumentsSummary: '{"path":"src/demo.ts"}',
            resultSummary: 'fixture content'
          })
    );
  }

  const durationMs = turns.length * 1_000;
  return createTraceFixture({
    turns,
    calls,
    endedAt: at(durationMs),
    summary: {
      totalDurationMs: durationMs,
      mainModel: 'model-a'
    }
  });
}

export function createInteractionTrace(): TraceView {
  const calls = [
    makeModelCall({
      id: 'model-1',
      turnId: 'turn-1',
      startMs: 0,
      durationMs: 900,
      provider: 'deepseek',
      model: 'deepseek-flash',
      inputSummary: 'Inspect docs/README.md',
      outputSummary: 'I will read the file.'
    }),
    makeToolCall({
      id: 'tool-read',
      turnId: 'turn-1',
      startMs: 150,
      durationMs: 220,
      name: 'read',
      parentCallId: 'model-1',
      argumentsSummary: '{"path":"docs/README.md"}',
      resultSummary: 'README content',
      rawRef: 'raw/trace/tool-read.raw.json'
    }),
    makeToolCall({
      id: 'tool-shell',
      turnId: 'turn-1',
      startMs: 180,
      durationMs: 260,
      name: 'bash',
      argumentsSummary: '{"command":"npm test"}',
      resultSummary: 'tests passed',
      rawRef: 'raw/trace/tool-shell.raw.json'
    }),
    makeToolCall({
      id: 'tool-failed',
      turnId: 'turn-1',
      startMs: 320,
      durationMs: 180,
      name: 'write',
      status: 'failed',
      argumentsSummary: '{"path":"src/blocked.ts"}',
      resultSummary: 'permission denied',
      errorSummary: 'EACCES: permission denied'
    }),
    makeModelCall({
      id: 'model-2',
      turnId: 'turn-2',
      startMs: 1_200,
      durationMs: 1_100,
      provider: 'openai',
      model: 'gpt-test',
      ttftMs: null,
      firstOutputType: 'unknown',
      inputSummary: 'Summarize results',
      outputSummary: 'Done'
    })
  ];

  return createTraceFixture({
    turns: [
      makeTurn({
        id: 'turn-1',
        index: 1,
        startMs: 0,
        durationMs: 1_000,
        callIds: ['model-1', 'tool-read', 'tool-shell', 'tool-failed']
      }),
      makeTurn({
        id: 'turn-2',
        index: 2,
        startMs: 1_100,
        durationMs: 1_300,
        callIds: ['model-2']
      })
    ],
    calls,
    endedAt: at(2_500),
    summary: {
      totalDurationMs: 2_500,
      mainModel: 'deepseek-flash'
    },
    relations: [
      {
        kind: 'parent-child',
        callIds: ['model-1', 'tool-read'],
        evidence: 'nestedCalls'
      },
      {
        kind: 'parallel',
        callIds: ['tool-read', 'tool-shell'],
        evidence: 'time-overlap'
      }
    ]
  });
}
