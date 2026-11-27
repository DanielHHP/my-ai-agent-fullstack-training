import {
  createAgentSession,
  ModelRuntime,
  SessionManager,
  type AgentSessionEvent,
} from "@earendil-works/pi-coding-agent";

import type { AgentConfig } from "../config.js";
import { mapPiEvent, type MappedPiEvent } from "./event-mapper.js";

export interface PiSession {
  subscribe(listener: (event: AgentSessionEvent) => void): () => void;
  prompt(text: string): Promise<void>;
  abort(): Promise<void>;
  dispose(): void;
  getLastAssistantText(): string | undefined;
}

export type PiSessionFactory = () => Promise<PiSession>;

export interface PiRunHooks {
  onDelta?: (delta: string, contentIndex: number) => void;
  onUsage?: (usage: unknown) => void;
}

export interface PiRunResult {
  output: string;
  usage: unknown;
}

export class PiRunTimeoutError extends Error {
  readonly code = "PI_RUN_TIMEOUT";

  constructor(timeoutMs: number) {
    super(`PI run exceeded ${timeoutMs}ms`);
    this.name = "PiRunTimeoutError";
  }
}

export class PiEmptyAnswerError extends Error {
  readonly code = "PI_EMPTY_ANSWER";

  constructor() {
    super("PI completed without a non-empty answer");
    this.name = "PiEmptyAnswerError";
  }
}

export class PiRunner {
  constructor(
    private readonly createSession: PiSessionFactory,
    private readonly timeoutMs: number,
  ) {}

  async run(prompt: string, hooks: PiRunHooks = {}): Promise<PiRunResult> {
    const session = await this.createSession();
    let latestMessage = "";
    let latestUsage: unknown = undefined;
    const unsubscribe = session.subscribe((event) => {
      const mapped = mapPiEvent(event);
      if (!mapped) {
        return;
      }
      applyEvent(mapped, hooks, (text) => {
        latestMessage = text;
      }, (usage) => {
        latestUsage = usage;
      });
    });

    let timer: NodeJS.Timeout | undefined;
    try {
      const promptPromise = session.prompt(prompt);
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void session
            .abort()
            .catch(() => undefined)
            .finally(() => {
              reject(new PiRunTimeoutError(this.timeoutMs));
            });
        }, this.timeoutMs);
      });

      await Promise.race([promptPromise, timeoutPromise]);
      const finalText = session.getLastAssistantText() ?? latestMessage;
      const output = finalText.trim();
      if (!output) {
        throw new PiEmptyAnswerError();
      }
      return {
        output,
        usage: latestUsage,
      };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
      unsubscribe();
      session.dispose();
    }
  }
}

export async function createPiSessionFactory(
  config: AgentConfig,
): Promise<PiSessionFactory> {
  const modelRuntime = await ModelRuntime.create({
    modelsPath: config.piModelsPath,
    allowModelNetwork: false,
  });
  const model = modelRuntime.getModel(
    config.piModelProvider,
    config.piModelId,
  );
  if (!model) {
    throw new Error(
      `PI model not found: ${config.piModelProvider}/${config.piModelId}`,
    );
  }

  return async () => {
    const { session } = await createAgentSession({
      agentDir: config.piAgentDir,
      modelRuntime,
      model,
      thinkingLevel: "off",
      noTools: "all",
      sessionManager: SessionManager.inMemory(),
    });
    return session;
  };
}

function applyEvent(
  event: MappedPiEvent,
  hooks: PiRunHooks,
  setLatestMessage: (text: string) => void,
  setLatestUsage: (usage: unknown) => void,
): void {
  if (event.kind === "text-delta") {
    hooks.onDelta?.(event.delta, event.contentIndex);
    return;
  }
  if (event.kind === "assistant-message") {
    setLatestMessage(event.text);
    setLatestUsage(event.usage);
    hooks.onUsage?.(event.usage);
  }
}
