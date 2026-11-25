import type {
  TraceRecord,
  TraceView
} from '@pi-trace-visual/shared';
import { TraceViewSchema } from '@pi-trace-visual/shared';
import { summarizeTrace } from '../domain/summary.js';

const EXAMPLE_START = '2026-01-15T09:00:00.000Z';

function at(offsetMs: number): string {
  return new Date(Date.parse(EXAMPLE_START) + offsetMs).toISOString();
}

export function createDefaultExampleRecord(): TraceRecord {
  return {
    schemaVersion: 1,
    meta: {
      traceId: 'example-default',
      sessionId: 'example-session',
      piVersion: '1.5.2',
      source: 'example',
      createdAt: EXAMPLE_START,
      timeZone: 'Asia/Shanghai'
    },
    session: {
      id: 'example-session',
      name: '示例：验证离线轨迹回放',
      cwdSummary: '<workspace>/demo-project',
      startedAt: EXAMPLE_START,
      branch: 'active'
    },
    trace: {
      id: 'example-default',
      startedAt: EXAMPLE_START,
      endedAt: at(7_200),
      durationMs: 7_200,
      status: 'completed',
      completeness: 'complete'
    },
    turns: [
      {
        id: 'turn-1',
        index: 1,
        startedAt: at(0),
        endedAt: at(1_800),
        durationMs: 1_800,
        status: 'failed',
        callIds: ['model-plan', 'tool-read', 'tool-bash']
      },
      {
        id: 'turn-2',
        index: 2,
        startedAt: at(2_400),
        endedAt: at(7_200),
        durationMs: 4_800,
        status: 'cancelled',
        callIds: ['model-summary', 'tool-cancel']
      }
    ],
    calls: [
      {
        id: 'model-plan',
        traceId: 'example-default',
        turnId: 'turn-1',
        type: 'model',
        name: 'demo-plan',
        parentCallId: null,
        startedAt: at(0),
        durationMs: 1_100,
        status: 'success',
        inputSummary: '检查演示项目并规划验证步骤',
        outputSummary: '先读取示例文件，再运行测试命令。',
        errorSummary: null,
        model: {
          provider: 'demo-provider',
          model: 'demo-plan',
          ttftMs: 320,
          firstOutputType: 'tool_call',
          generationMs: 1_100,
          usage: {
            input: 640,
            output: 96,
            totalTokens: 736,
            cacheRead: 0,
            cacheWrite: 0,
            reasoning: 42
          },
          stopReason: 'toolUse'
        }
      },
      {
        id: 'tool-read',
        traceId: 'example-default',
        turnId: 'turn-1',
        type: 'tool',
        name: 'read',
        parentCallId: 'model-plan',
        startedAt: at(250),
        durationMs: 500,
        status: 'success',
        inputSummary: 'Read src/demo.ts',
        outputSummary: 'export function demo() { return "ok"; }',
        errorSummary: null,
        tool: {
          toolName: 'read',
          argumentsSummary: '{"path":"src/demo.ts"}',
          resultSummary: 'export function demo() { return "ok"; }',
          errorSummary: null,
          rawRef: null
        }
      },
      {
        id: 'tool-bash',
        traceId: 'example-default',
        turnId: 'turn-1',
        type: 'tool',
        name: 'bash',
        parentCallId: 'model-plan',
        startedAt: at(420),
        durationMs: 650,
        status: 'failed',
        inputSummary: 'Run npm test -- --run',
        outputSummary: 'One demo assertion failed.',
        errorSummary: 'Command exited with status 1.',
        tool: {
          toolName: 'bash',
          argumentsSummary:
            '{"command":"npm test -- --run","cwd":"<workspace>/demo-project"}',
          resultSummary: 'One demo assertion failed.',
          errorSummary: 'Command exited with status 1.',
          rawRef: null
        }
      },
      {
        id: 'model-summary',
        traceId: 'example-default',
        turnId: 'turn-2',
        type: 'model',
        name: 'demo-summary',
        parentCallId: null,
        startedAt: at(2_400),
        durationMs: 3_000,
        status: 'success',
        inputSummary: '汇总演示验证结果',
        outputSummary: '文件读取成功，测试命令失败，等待写入步骤。',
        errorSummary: null,
        model: {
          provider: 'demo-provider',
          model: 'demo-summary',
          ttftMs: 680,
          firstOutputType: 'text',
          generationMs: 3_000,
          usage: {
            input: 1_120,
            output: 148,
            totalTokens: 1_268,
            cacheRead: 256,
            cacheWrite: 0,
            reasoning: 64
          },
          stopReason: 'stop'
        }
      },
      {
        id: 'tool-cancel',
        traceId: 'example-default',
        turnId: 'turn-2',
        type: 'tool',
        name: 'write',
        parentCallId: 'model-summary',
        startedAt: at(3_900),
        durationMs: 1_400,
        status: 'cancelled',
        inputSummary: '更新临时演示文件',
        outputSummary: '用户取消了写入步骤。',
        errorSummary: null,
        tool: {
          toolName: 'write',
          argumentsSummary: '{"path":"src/demo.tmp.ts"}',
          resultSummary: '用户取消了写入步骤。',
          errorSummary: null,
          rawRef: null
        }
      }
    ],
    relations: [
      {
        kind: 'parent-child',
        callIds: ['model-plan', 'tool-read'],
        evidence: 'nestedCalls'
      },
      {
        kind: 'parallel',
        callIds: ['tool-read', 'tool-bash'],
        evidence: 'time-overlap'
      },
      {
        kind: 'parent-child',
        callIds: ['model-summary', 'tool-cancel'],
        evidence: 'nestedCalls'
      }
    ],
    warnings: []
  };
}

export function createDefaultExampleTrace(): TraceView {
  const record = createDefaultExampleRecord();
  return TraceViewSchema.parse({
    schemaVersion: record.schemaVersion,
    traceId: record.meta.traceId,
    isExample: true,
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
  });
}

export function loadDefaultExampleTrace(): TraceView {
  const parsed = TraceViewSchema.safeParse(createDefaultExampleTrace());
  if (!parsed.success) {
    throw new Error('EXAMPLE_LOAD_FAILED');
  }
  return parsed.data;
}
