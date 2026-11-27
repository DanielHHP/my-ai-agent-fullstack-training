import { EventEmitter } from "node:events";
import {
  appendFile,
  mkdir,
  readFile,
} from "node:fs/promises";
import path from "node:path";

export const RUN_EVENT_TYPES = [
  "run.status",
  "run.delta",
  "run.completed",
  "run.failed",
] as const;

export type RunEventType = (typeof RUN_EVENT_TYPES)[number];

export interface RunEvent {
  id: number;
  runId: string;
  type: RunEventType;
  createdAt: string;
  data: Record<string, unknown>;
}

export class RunEventStore {
  private readonly sequences = new Map<string, number>();
  private readonly locks = new Map<string, Promise<void>>();

  constructor(private readonly rootDir: string) {}

  async initialize(): Promise<void> {
    await mkdir(this.rootDir, { recursive: true });
  }

  async append(
    runId: string,
    type: RunEventType,
    data: Record<string, unknown>,
    createdAt = new Date().toISOString(),
  ): Promise<RunEvent> {
    return this.withLock(runId, async () => {
      const id = await this.nextSequence(runId);
      const event: RunEvent = {
        id,
        runId,
        type,
        createdAt,
        data,
      };
      await mkdir(this.runDir(runId), { recursive: true });
      await appendFile(
        this.eventPath(runId),
        `${JSON.stringify(event)}\n`,
        { mode: 0o600 },
      );
      this.sequences.set(runId, id);
      return event;
    });
  }

  async readAfter(runId: string, lastEventId: number): Promise<RunEvent[]> {
    const events = await this.readAll(runId);
    return events.filter((event) => event.id > lastEventId);
  }

  async latestId(runId: string): Promise<number> {
    const events = await this.readAll(runId);
    return events.at(-1)?.id ?? 0;
  }

  private async nextSequence(runId: string): Promise<number> {
    const current = this.sequences.get(runId);
    if (current !== undefined) {
      return current + 1;
    }
    const events = await this.readAll(runId);
    return (events.at(-1)?.id ?? 0) + 1;
  }

  private async readAll(runId: string): Promise<RunEvent[]> {
    try {
      const content = await readFile(this.eventPath(runId), "utf8");
      const events = content
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as RunEvent);
      const latest = events.at(-1)?.id;
      if (latest !== undefined) {
        this.sequences.set(runId, latest);
      }
      return events;
    } catch (error) {
      if (isFileNotFound(error)) {
        return [];
      }
      throw error;
    }
  }

  private async withLock<T>(
    runId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const previous = this.locks.get(runId) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    this.locks.set(runId, tail);

    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this.locks.get(runId) === tail) {
        this.locks.delete(runId);
      }
    }
  }

  private runDir(runId: string): string {
    return path.join(this.rootDir, runId);
  }

  private eventPath(runId: string): string {
    return path.join(this.runDir(runId), "events.jsonl");
  }
}

export class RunEventHub {
  private readonly emitter = new EventEmitter();

  subscribe(runId: string, listener: (event: RunEvent) => void): () => void {
    const channel = this.channel(runId);
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  publish(event: RunEvent): void {
    this.emitter.emit(this.channel(event.runId), event);
  }

  private channel(runId: string): string {
    return `run:${runId}`;
  }
}

function isFileNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
