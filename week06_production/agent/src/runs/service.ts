import { randomUUID } from "node:crypto";

import {
  PiEmptyAnswerError,
  PiRunTimeoutError,
  type PiRunHooks,
  type PiRunResult,
} from "../pi/runtime.js";
import type { RunEvent, RunEventHub, RunEventStore } from "./events.js";
import type { QueueStats, RunQueue } from "./queue.js";
import type { RunStore } from "./store.js";
import {
  assertStatusTransition,
  createQueuedRun,
  isTerminalStatus,
  type RunError,
  type RunRecord,
} from "./types.js";

export interface RunExecutor {
  run(prompt: string, hooks?: PiRunHooks): Promise<PiRunResult>;
}

export interface RunObserver {
  onRunStarted?(run: RunRecord): void;
  onRunFinished?(run: RunRecord): void;
}

export interface CreateRunInput {
  prompt: string;
  tenant: string;
}

export interface RunServiceDependencies {
  store: RunStore;
  events: RunEventStore;
  hub: RunEventHub;
  queue: RunQueue;
  executor: RunExecutor;
  observer?: RunObserver;
}

export class RunService {
  private readonly terminalWaiters = new Map<
    string,
    Set<(run: RunRecord) => void>
  >();

  constructor(private readonly dependencies: RunServiceDependencies) {}

  async initialize(): Promise<void> {
    await this.dependencies.store.initialize();
    await this.dependencies.events.initialize();
    await this.recover();
  }

  async createRun(input: CreateRunInput): Promise<RunRecord> {
    const runId = randomUUID();
    const ticket = this.dependencies.queue.reserve(runId);
    const run = createQueuedRun({
      runId,
      tenant: input.tenant,
      prompt: input.prompt,
    });

    try {
      await this.dependencies.store.create(run);
      await this.appendAndPublish(run, "run.status", {
        status: run.status,
        tenant: run.tenant,
      });
      this.dependencies.queue.commit(ticket, () => this.execute(runId));
      return run;
    } catch (error) {
      this.dependencies.queue.cancel(ticket);
      await this.dependencies.store.delete(runId);
      throw error;
    }
  }

  async getRun(runId: string): Promise<RunRecord | undefined> {
    return this.dependencies.store.get(runId);
  }

  async waitForTerminal(
    runId: string,
    timeoutMs: number,
  ): Promise<RunRecord | undefined> {
    const current = await this.getRun(runId);
    if (!current || isTerminalStatus(current.status)) {
      return current;
    }

    return new Promise<RunRecord | undefined>((resolve) => {
      let settled = false;
      const finish = (run: RunRecord | undefined): void => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        this.removeTerminalWaiter(runId, finish);
        resolve(run);
      };
      const timer = setTimeout(() => {
        void this.getRun(runId).then(finish, () => finish(undefined));
      }, Math.max(0, timeoutMs));

      const waiters = this.terminalWaiters.get(runId) ?? new Set();
      waiters.add(finish);
      this.terminalWaiters.set(runId, waiters);

      void this.getRun(runId).then((latest) => {
        if (latest && isTerminalStatus(latest.status)) {
          finish(latest);
        }
      });
    });
  }

  queueStats(): QueueStats {
    return this.dependencies.queue.stats();
  }

  async shutdown(): Promise<void> {
    await this.dependencies.queue.waitForIdle();
  }

  private async execute(runId: string): Promise<void> {
    const queued = await this.getRun(runId);
    if (!queued || queued.status !== "queued") {
      return;
    }

    const startedAt = new Date().toISOString();
    const running: RunRecord = {
      ...queued,
      status: "running",
      startedAt,
      updatedAt: startedAt,
    };
    assertStatusTransition(queued.status, running.status);

    let eventChain = Promise.resolve();
    const enqueueEvent = (
      type: RunEvent["type"],
      data: Record<string, unknown>,
    ): void => {
      eventChain = eventChain.then(async () => {
        await this.appendAndPublish(running, type, data);
      });
    };

    try {
      await this.dependencies.store.save(running);
      await this.appendAndPublish(running, "run.status", {
        status: running.status,
        tenant: running.tenant,
      });
      this.dependencies.observer?.onRunStarted?.(running);

      const result = await this.dependencies.executor.run(running.input, {
        onDelta: (delta, contentIndex) => {
          if (delta) {
            enqueueEvent("run.delta", {
              contentIndex,
              delta,
            });
          }
        },
      });
      await eventChain;
      const finishedAt = new Date().toISOString();
      const completed: RunRecord = {
        ...running,
        status: "completed",
        output: result.output,
        finishedAt,
        updatedAt: finishedAt,
        durationMs: durationMs(running.startedAt, finishedAt),
      };
      assertStatusTransition(running.status, completed.status);
      await this.dependencies.store.save(completed);
      await this.appendAndPublish(completed, "run.completed", {
        status: completed.status,
        output: completed.output,
        duration_ms: completed.durationMs,
        usage: result.usage ?? null,
      });
      this.dependencies.observer?.onRunFinished?.(completed);
      this.notifyTerminal(completed);
    } catch (error) {
      await eventChain.catch(() => undefined);
      const finishedAt = new Date().toISOString();
      const failure = toRunError(error);
      const failed: RunRecord = {
        ...running,
        status: "failed",
        output: "",
        error: failure,
        finishedAt,
        updatedAt: finishedAt,
        durationMs: durationMs(running.startedAt, finishedAt),
      };
      assertStatusTransition(running.status, failed.status);
      try {
        await this.dependencies.store.save(failed);
        await this.appendAndPublish(failed, "run.failed", {
          status: failed.status,
          error: failed.error,
          duration_ms: failed.durationMs,
        });
        this.dependencies.observer?.onRunFinished?.(failed);
        this.notifyTerminal(failed);
      } catch {
        // If persistence itself is unavailable there is no reliable state to
        // expose. The queue guard prevents an unhandled task rejection.
      }
    }
  }

  private async appendAndPublish(
    run: RunRecord,
    type: RunEvent["type"],
    data: Record<string, unknown>,
  ): Promise<void> {
    const event = await this.dependencies.events.append(
      run.runId,
      type,
      data,
    );
    this.dependencies.hub.publish(event);
  }

  private async recover(): Promise<void> {
    const runs = await this.dependencies.store.list();
    for (const run of runs) {
      if (run.status === "running") {
        const finishedAt = new Date().toISOString();
        const failed: RunRecord = {
          ...run,
          status: "failed",
          output: "",
          error: {
            code: "RUN_INTERRUPTED",
            message: "Agent process restarted while the run was executing",
          },
          finishedAt,
          updatedAt: finishedAt,
          durationMs: durationMs(run.startedAt, finishedAt),
        };
        await this.dependencies.store.save(failed);
        await this.appendAndPublish(failed, "run.failed", {
          status: failed.status,
          error: failed.error,
          duration_ms: failed.durationMs,
        });
        this.dependencies.observer?.onRunFinished?.(failed);
        this.notifyTerminal(failed);
        continue;
      }

      if (run.status === "queued") {
        try {
          const ticket = this.dependencies.queue.reserve(run.runId);
          this.dependencies.queue.commit(ticket, () => this.execute(run.runId));
        } catch {
          await this.failRecoveredRun(
            run,
            "RUN_RECOVERY_CAPACITY_EXCEEDED",
            "Queued run could not be restored within queue capacity",
          );
        }
      }
    }
  }

  private async failRecoveredRun(
    run: RunRecord,
    code: string,
    message: string,
  ): Promise<void> {
    const finishedAt = new Date().toISOString();
    const failed: RunRecord = {
      ...run,
      status: "failed",
      output: "",
      error: { code, message },
      finishedAt,
      updatedAt: finishedAt,
      durationMs: null,
    };
    await this.dependencies.store.save(failed);
    await this.appendAndPublish(failed, "run.failed", {
      status: failed.status,
      error: failed.error,
      duration_ms: failed.durationMs,
    });
    this.dependencies.observer?.onRunFinished?.(failed);
    this.notifyTerminal(failed);
  }

  private notifyTerminal(run: RunRecord): void {
    const waiters = this.terminalWaiters.get(run.runId);
    if (!waiters) {
      return;
    }
    this.terminalWaiters.delete(run.runId);
    for (const waiter of waiters) {
      waiter(run);
    }
  }

  private removeTerminalWaiter(
    runId: string,
    waiter: (run: RunRecord) => void,
  ): void {
    const waiters = this.terminalWaiters.get(runId);
    if (!waiters) {
      return;
    }
    waiters.delete(waiter);
    if (waiters.size === 0) {
      this.terminalWaiters.delete(runId);
    }
  }
}

function durationMs(startedAt: string | null, finishedAt: string): number {
  if (!startedAt) {
    return 0;
  }
  return Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt));
}

function toRunError(error: unknown): RunError {
  if (error instanceof PiRunTimeoutError) {
    return {
      code: error.code,
      message: "Agent run exceeded the configured execution timeout",
    };
  }
  if (error instanceof PiEmptyAnswerError) {
    return {
      code: error.code,
      message: "Agent completed without a non-empty answer",
    };
  }

  const message =
    error instanceof Error ? error.message : "Unknown agent execution failure";
  return {
    code: "AGENT_RUN_FAILED",
    message: sanitizeErrorMessage(message),
  };
}

function sanitizeErrorMessage(message: string): string {
  return message
    .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[REDACTED]")
    .slice(0, 500);
}
