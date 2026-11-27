import type { AgentSessionEvent } from "@earendil-works/pi-coding-agent";

export type MappedPiEvent =
  | {
      kind: "text-delta";
      contentIndex: number;
      delta: string;
    }
  | {
      kind: "assistant-message";
      text: string;
      usage: unknown;
    }
  | {
      kind: "settled";
      aborted: boolean;
    };

export function mapPiEvent(event: AgentSessionEvent): MappedPiEvent | undefined {
  if (event.type === "message_update") {
    if (
      event.assistantMessageEvent.type === "text_delta" &&
      typeof event.assistantMessageEvent.delta === "string"
    ) {
      return {
        kind: "text-delta",
        contentIndex: event.assistantMessageEvent.contentIndex,
        delta: event.assistantMessageEvent.delta,
      };
    }

    return undefined;
  }

  if (event.type === "message_end") {
    const message = event.message;
    if (message.role !== "assistant") {
      return undefined;
    }
    return {
      kind: "assistant-message",
      text: extractAssistantText(message),
      usage: message.usage,
    };
  }

  if (event.type === "agent_settled") {
    return {
      kind: "settled",
      aborted: event.aborted,
    };
  }

  return undefined;
}

export function extractAssistantText(message: {
  content: unknown;
}): string {
  if (typeof message.content === "string") {
    return message.content;
  }

  if (!Array.isArray(message.content)) {
    return "";
  }

  return message.content
    .map((block) => {
      if (
        typeof block === "object" &&
        block !== null &&
        "type" in block &&
        block.type === "text" &&
        "text" in block &&
        typeof block.text === "string"
      ) {
        return block.text;
      }
      return "";
    })
    .join("");
}
