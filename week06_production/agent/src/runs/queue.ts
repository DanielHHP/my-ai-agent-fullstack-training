import { randomUUID } from "node:crypto";

export type QueueTicketKind = "immediate" | "queued";

export interface QueueTicket {
  readonly id: string;
  readonly runId: string;
  readonly kind: QueueTicketKind;
}

interface PendingRun {
  readonly id: string;
  readonly runId: string;
  task: (() => Promise<void>) | null;
}

export interface QueueStats {
  running: number;
  queued: number;
  capacity: number;
}

export class RunQueueFullError extends Error {
  readonly code = "RUN_QUEUE_FULL";

  constructor() {
    super("Agent run queue is full");
    this.name = "RunQueueFullError";
  }
}

export class RunQueue {
  private running = 0;
  private readonly pending: PendingRun[] = [];
  private readonly idleWaiters: Array<() => void> = [];

  constructor(
    private readonly maxConcurrency: number,
    private readonly maxQueueSize: number,
  ) {
    if (maxConcurrency < 1) {
      throw new Error("maxConcurrency must be at least 1");
    }
    if (maxQueueSize < 0) {
      throw new Error("maxQueueSize cannot be negative");
    }
  }

  reserve(runId: string): QueueTicket {
    if (this.running < this.maxConcurrency) {
      this.running += 1;
      return {
        id: randomUUID(),
        runId,
        kind: "immediate",
      };
    }

    if (this.pending.length >= this.maxQueueSize) {
      throw new RunQueueFullError();
    }

    const pending: PendingRun = {
      id: randomUUID(),
      runId,
      task: null,
    };
    this.pending.push(pending);
    return {
      id: pending.id,
      runId,
      kind: "queued",
    };
  }

  commit(ticket: QueueTicket, task: () => Promise<void>): void {
    if (ticket.kind === "immediate") {
      void this.execute(task);
      return;
    }

    const pending = this.pending.find((entry) => entry.id === ticket.id);
    if (!pending) {
      throw new Error(`Queue reservation not found: ${ticket.id}`);
    }
    pending.task = task;
    this.drain();
  }

  cancel(ticket: QueueTicket): void {
    if (ticket.kind === "immediate") {
      this.running = Math.max(0, this.running - 1);
      this.drain();
      return;
    }

    const index = this.pending.findIndex((entry) => entry.id === ticket.id);
    if (index >= 0) {
      this.pending.splice(index, 1);
    }
  }

  stats(): QueueStats {
    return {
      running: this.running,
      queued: this.pending.length,
      capacity: this.maxConcurrency + this.maxQueueSize,
    };
  }

  waitForIdle(): Promise<void> {
    if (this.running === 0 && this.pending.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }

  private drain(): void {
    while (
      this.running < this.maxConcurrency &&
      this.pending.length > 0 &&
      this.pending[0]?.task
    ) {
      const next = this.pending.shift();
      if (!next?.task) {
        break;
      }
      this.running += 1;
      void this.execute(next.task);
    }
  }

  private async execute(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch {
      // The submitted task owns run-level error persistence. This guard keeps
      // the queue from producing an unhandled rejection if that layer fails.
    } finally {
      this.running -= 1;
      this.drain();
      this.notifyIdleIfNeeded();
    }
  }

  private notifyIdleIfNeeded(): void {
    if (this.running !== 0 || this.pending.length !== 0) {
      return;
    }
    for (const resolve of this.idleWaiters.splice(0)) {
      resolve();
    }
  }
}
