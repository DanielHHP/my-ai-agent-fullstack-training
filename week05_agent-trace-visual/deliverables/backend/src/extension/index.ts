import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { TraceBuilder } from '../domain/trace-builder.js';
import { resolveTraceRoot } from '../catalog/trace-root.js';
import { TraceWriter } from '../persistence/trace-writer.js';
import {
  assistantError,
  assistantStatus,
  firstOutputType,
  isAssistantMessage,
  normalizeUsage,
  summarizeMessageContent
} from './message-utils.js';
import { detectPiVersion } from './pi-version.js';

export default function traceVisualExtension(pi: ExtensionAPI): void {
  if (process.env.PI_TRACE_VISUAL_DISABLED === '1') {
    return;
  }

  const writer = new TraceWriter(resolveTraceRoot());
  const piVersion = detectPiVersion();
  let builder: TraceBuilder | null = null;
  let pendingInputSummary = '';

  const safely = (
    eventName: string,
    action: () => void | Promise<void>
  ): Promise<void> =>
    Promise.resolve()
      .then(action)
      .catch((error: unknown) => {
        builder?.addWarning(
          'CAPTURE_ERROR',
          `Trace capture failed while handling ${eventName}.`
        );
        if (process.env.PI_TRACE_VISUAL_DEBUG === '1') {
          const detail = error instanceof Error ? error.message : 'unknown error';
          process.stderr.write(
            `[pi-trace] capture failed: ${eventName}: ${detail}\n`
          );
        }
      });

  const flush = async (settled: boolean, aborted = false): Promise<void> => {
    if (!builder) {
      return;
    }

    const activeBuilder = builder;
    builder = null;

    let result;
    try {
      result = activeBuilder.finish({ settled, aborted });
    } catch (error) {
      if (process.env.PI_TRACE_VISUAL_DEBUG === '1') {
        const detail = error instanceof Error ? error.message : 'unknown error';
        process.stderr.write(`[pi-trace] trace finalization failed: ${detail}\n`);
      }
      return;
    }

    try {
      await writer.write(result.record, result.rawPayloads);
    } catch (error) {
      // Persistence must never interrupt Pi's conversation.
      if (process.env.PI_TRACE_VISUAL_DEBUG === '1') {
        const detail = error instanceof Error ? error.message : 'unknown error';
        process.stderr.write(`[pi-trace] trace persistence failed: ${detail}\n`);
      }
    }
  };

  pi.on('session_start', async () => {
    await safely('session_start', async () => {
      if (builder) {
        await flush(false);
      }
      pendingInputSummary = '';
    });
  });

  pi.on('session_info_changed', async (event) => {
    await safely('session_info_changed', () => {
      if (event.name) {
        builder?.setSessionName(event.name);
      }
    });
  });

  pi.on('before_agent_start', async (event) => {
    await safely('before_agent_start', () => {
      pendingInputSummary =
        event.messageType === 'user'
          ? event.prompt
          : summarizeMessageContent(event.message.content);
    });
  });

  pi.on('agent_start', async (_event, ctx) => {
    await safely('agent_start', () => {
      if (builder) {
        builder.addWarning(
          'LOW_LEVEL_AGENT_RESTARTED',
          'A new low-level agent run started before agent_settled and remains in the same Trace.',
          'info'
        );
        return;
      }

      builder = new TraceBuilder({
        sessionId: ctx.sessionManager.getSessionId(),
        sessionName:
          ctx.sessionManager.getSessionName() ||
          ctx.sessionManager.getSessionId(),
        sessionStartedAt:
          ctx.sessionManager.getHeader()?.timestamp ?? new Date().toISOString(),
        cwd: ctx.sessionManager.getCwd(),
        piVersion
      });
      builder.setPendingInputSummary(pendingInputSummary);
    });
  });

  pi.on('turn_start', async (event) => {
    await safely('turn_start', () => {
      builder?.startTurn(event.turnIndex + 1);
    });
  });

  pi.on('before_provider_request', async (_event, ctx: ExtensionContext) => {
    await safely('before_provider_request', () => {
      builder?.beginModelCall(
        ctx.model?.provider ?? 'unknown',
        ctx.model?.id ?? 'unknown'
      );
    });
  });

  pi.on('message_update', async (event) => {
    await safely('message_update', () => {
      const type = firstOutputType(event.assistantMessageEvent.type);
      if (type) {
        builder?.observeModelOutput(type);
      }
    });
  });

  pi.on('message_end', async (event) => {
    await safely('message_end', () => {
      if (!isAssistantMessage(event.message)) {
        return;
      }

      builder?.finishModelCall({
        provider:
          typeof event.message.provider === 'string'
            ? event.message.provider
            : 'unknown',
        model:
          typeof event.message.model === 'string' ? event.message.model : 'unknown',
        usage: normalizeUsage(event.message.usage),
        stopReason:
          typeof event.message.stopReason === 'string'
            ? event.message.stopReason
            : 'unknown',
        status: assistantStatus(event.message.stopReason),
        outputSummary: summarizeMessageContent(event.message.content),
        errorSummary: assistantError(event.message)
      });
    });
  });

  pi.on('tool_execution_start', async (event) => {
    await safely('tool_execution_start', () => {
      builder?.beginToolCall(
        event.toolCallId,
        event.toolName,
        event.args,
        event.parentToolCallId
      );
    });
  });

  pi.on('tool_execution_end', async (event) => {
    await safely('tool_execution_end', () => {
      builder?.finishToolCall(
        event.toolCallId,
        event.result,
        event.isError,
        event.durationMs
      );
    });
  });

  pi.on('turn_end', async (event) => {
    await safely('turn_end', () => {
      const status =
        event.outcome === 'aborted'
          ? 'cancelled'
          : event.outcome === 'error'
            ? 'failed'
            : 'success';
      builder?.endTurn(event.turnIndex + 1, status);
    });
  });

  pi.on('session_compact_failed', async (event) => {
    await safely('session_compact_failed', () => {
      builder?.addWarning(
        'COMPACTION_FAILED',
        event.aborted
          ? 'Context compaction was aborted.'
          : 'Context compaction failed.'
      );
    });
  });

  pi.on('agent_settled', async (event) => {
    await safely('agent_settled', async () => {
      await flush(true, event.aborted);
      pendingInputSummary = '';
    });
  });

  pi.on('session_shutdown', async () => {
    await safely('session_shutdown', async () => {
      await flush(false);
      pendingInputSummary = '';
    });
  });
}
