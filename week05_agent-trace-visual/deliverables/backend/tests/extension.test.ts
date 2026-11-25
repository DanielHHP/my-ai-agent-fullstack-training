import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { describe, expect, it, vi } from 'vitest';
import { TraceCatalog } from '../src/catalog/trace-catalog.js';
import traceVisualExtension from '../src/extension/index.js';

type Handler = (event: unknown, context: unknown) => unknown;

describe('Pi trace extension', () => {
  it('captures a complete run through Pi lifecycle events', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pi-trace-extension-'));
    vi.stubEnv('PI_TRACE_VISUAL_DIR', root);
    vi.stubEnv('PI_TRACE_VISUAL_DISABLED', '');
    vi.stubEnv('PI_TRACE_VISUAL_DEBUG', '1');

    const handlers = new Map<string, Handler>();
    const fakeApi = {
      on: (event: string, handler: Handler) => {
        handlers.set(event, handler);
        return () => undefined;
      }
    } as unknown as ExtensionAPI;
    traceVisualExtension(fakeApi);

    const context = {
      model: {
        provider: 'deepseek',
        id: 'deepseek-chat'
      },
      sessionManager: {
        getSessionId: () => 'extension-session',
        getSessionName: () => 'Extension test',
        getHeader: () => ({
          timestamp: '2026-11-24T00:00:00.000Z'
        }),
        getCwd: () => '/workspace/demo-project'
      }
    };

    await invoke(handlers, 'before_agent_start', {
      messageType: 'user',
      prompt: 'Inspect a file'
    });
    await invoke(handlers, 'agent_start', {}, context);
    await invoke(handlers, 'turn_start', {
      turnIndex: 0
    });
    await invoke(handlers, 'before_provider_request', {}, context);
    await invoke(handlers, 'message_update', {
      message: { role: 'assistant' },
      assistantMessageEvent: { type: 'thinking_start' }
    });
    await invoke(handlers, 'message_end', {
      message: {
        role: 'assistant',
        provider: 'deepseek',
        model: 'deepseek-chat',
        content: [{ type: 'text', text: 'Reading the file.' }],
        usage: {
          input: 10,
          output: 5,
          totalTokens: 15,
          cacheRead: 0,
          cacheWrite: 0
        },
        stopReason: 'toolUse'
      }
    });
    await invoke(handlers, 'tool_execution_start', {
      toolCallId: 'tool-1',
      toolName: 'read',
      args: {
        path: '/workspace/demo-project/file.ts',
        authorization: 'Bearer should-not-leak'
      }
    });
    await invoke(handlers, 'tool_execution_end', {
      toolCallId: 'tool-1',
      toolName: 'read',
      result: { content: 'secret=should-not-leak' },
      isError: false,
      durationMs: 12
    });
    await invoke(handlers, 'turn_end', {
      turnIndex: 0,
      outcome: 'completed'
    });
    await invoke(handlers, 'agent_settled', {
      aborted: false
    });

    const catalog = new TraceCatalog({ root });
    const sessions = await catalog.listSessions();
    const traces = await catalog.listTraces('extension-session');
    const view = traces?.[0]
      ? await catalog.getTrace(traces[0].traceId)
      : null;

    expect({
      sessions,
      warnings: catalog.getWarnings()
    }).toMatchObject({
      sessions: [expect.objectContaining({ id: 'extension-session' })]
    });
    expect(view?.summary).toMatchObject({
      turnCount: 1,
      callCount: 2,
      modelCallCount: 1,
      toolCallCount: 1
    });
    expect(view?.turns[0]?.index).toBe(1);
    expect(view?.completeness).toBe('complete');
    expect(
      view?.calls.find((call) => call.type === 'model')?.model.firstOutputType
    ).toBe('thinking');
    expect(
      view?.calls.find((call) => call.type === 'tool')?.tool.argumentsSummary
    ).not.toContain('should-not-leak');

    const toolCall = view?.calls.find((call) => call.type === 'tool');
    if (!toolCall || toolCall.type !== 'tool' || !toolCall.tool.rawRef) {
      throw new Error('Expected a persisted tool call');
    }
    const rawContent = await readFile(join(root, 'v1', toolCall.tool.rawRef), 'utf8');
    expect(rawContent).not.toContain('should-not-leak');

    vi.unstubAllEnvs();
  });
});

async function invoke(
  handlers: Map<string, Handler>,
  eventName: string,
  event: unknown,
  context: unknown = {}
): Promise<void> {
  const handler = handlers.get(eventName);
  if (!handler) {
    throw new Error(`Handler not registered: ${eventName}`);
  }
  await handler(event, context);
}
