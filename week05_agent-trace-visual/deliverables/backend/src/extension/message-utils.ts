import type {
  CallStatus,
  FirstOutputType,
  Usage
} from '@pi-trace-visual/shared';

interface AssistantMessageLike {
  role: 'assistant';
  provider?: string;
  model?: string;
  content?: unknown;
  usage?: unknown;
  stopReason?: unknown;
  errorMessage?: unknown;
}

interface UsageLike {
  input?: unknown;
  output?: unknown;
  totalTokens?: unknown;
  cacheRead?: unknown;
  cacheWrite?: unknown;
  reasoning?: unknown;
}

export function isAssistantMessage(value: unknown): value is AssistantMessageLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'role' in value &&
    value.role === 'assistant'
  );
}

export function summarizeMessageContent(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }

  const parts: string[] = [];
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(block);
      continue;
    }
    if (typeof block !== 'object' || block === null) {
      continue;
    }

    if ('text' in block && typeof block.text === 'string') {
      parts.push(block.text);
    } else if ('thinking' in block && typeof block.thinking === 'string') {
      parts.push(block.thinking);
    } else if ('name' in block && typeof block.name === 'string') {
      parts.push(`[tool: ${block.name}]`);
    }
  }

  return parts.join('\n');
}

export function assistantStatus(stopReason: unknown): CallStatus {
  if (stopReason === 'aborted') {
    return 'cancelled';
  }
  if (stopReason === 'error') {
    return 'failed';
  }
  if (stopReason === 'pending' || stopReason === 'deferred') {
    return 'unknown';
  }
  return 'success';
}

export function assistantError(message: AssistantMessageLike): string | null {
  return typeof message.errorMessage === 'string' && message.errorMessage.trim()
    ? message.errorMessage
    : null;
}

export function firstOutputType(eventType: string): FirstOutputType | null {
  if (eventType.startsWith('thinking_')) {
    return 'thinking';
  }
  if (eventType.startsWith('text_')) {
    return 'text';
  }
  if (eventType.startsWith('toolcall_')) {
    return 'tool_call';
  }
  return null;
}

export function normalizeUsage(value: unknown): Usage {
  const usage =
    typeof value === 'object' && value !== null
      ? (value as UsageLike)
      : {};

  return {
    input: finiteIntegerOrNull(usage.input),
    output: finiteIntegerOrNull(usage.output),
    totalTokens: finiteIntegerOrNull(usage.totalTokens),
    cacheRead: finiteIntegerOrNull(usage.cacheRead),
    cacheWrite: finiteIntegerOrNull(usage.cacheWrite),
    reasoning: finiteIntegerOrNull(usage.reasoning)
  };
}

function finiteIntegerOrNull(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0
    ? Math.trunc(value)
    : null;
}
