import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from "prom-client";

import type { QueueStats } from "../runs/queue.js";
import type { RunObserver } from "../runs/service.js";
import type { RunRecord } from "../runs/types.js";

export class AgentMetrics implements RunObserver {
  private readonly registry = new Registry();
  private readonly runsTotal: Counter<"status" | "tenant">;
  private readonly runDuration: Histogram<"tenant">;
  private readonly sseConnections: Gauge<never>;

  constructor(getQueueStats: () => QueueStats) {
    collectDefaultMetrics({
      register: this.registry,
      prefix: "nodejs_",
    });

    this.runsTotal = new Counter({
      name: "agent_runs_total",
      help: "Total number of terminal Agent runs",
      labelNames: ["status", "tenant"],
      registers: [this.registry],
    });
    this.runDuration = new Histogram({
      name: "agent_run_duration_ms",
      help: "Agent run duration in milliseconds",
      labelNames: ["tenant"],
      buckets: [
        100, 500, 1_000, 2_500, 5_000, 10_000, 30_000, 60_000, 120_000,
        300_000,
      ],
      registers: [this.registry],
    });
    new Gauge({
      name: "agent_queue_depth",
      help: "Number of Agent runs waiting in the queue",
      registers: [this.registry],
      collect() {
        this.set(getQueueStats().queued);
      },
    });
    new Gauge({
      name: "agent_runs_in_flight",
      help: "Number of Agent runs currently executing",
      registers: [this.registry],
      collect() {
        this.set(getQueueStats().running);
      },
    });
    this.sseConnections = new Gauge({
      name: "agent_sse_connections",
      help: "Current number of open SSE connections",
      registers: [this.registry],
    });
  }

  onRunFinished(run: RunRecord): void {
    this.runsTotal.inc({
      status: run.status,
      tenant: run.tenant,
    });
    if (run.durationMs !== null) {
      this.runDuration.observe({ tenant: run.tenant }, run.durationMs);
    }
  }

  openSseConnection(): void {
    this.sseConnections.inc();
  }

  closeSseConnection(): void {
    this.sseConnections.dec();
  }

  async render(): Promise<string> {
    return this.registry.metrics();
  }

  get contentType(): string {
    return this.registry.contentType;
  }
}
