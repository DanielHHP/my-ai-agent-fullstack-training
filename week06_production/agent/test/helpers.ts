import type { FastifyInstance } from "fastify";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { createApp } from "../src/app.js";
import type { AgentConfig } from "../src/config.js";
import { AgentMetrics } from "../src/observability/metrics.js";
import type { PiRunHooks, PiRunResult } from "../src/pi/runtime.js";
import { RunEventHub, RunEventStore } from "../src/runs/events.js";
import { RunQueue } from "../src/runs/queue.js";
import {
  RunService,
  type RunExecutor,
} from "../src/runs/service.js";
import { RunStore } from "../src/runs/store.js";

export function testConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return {
    host: "127.0.0.1",
    port: 8080,
    gatewayBaseUrl: "http://gateway:4000",
    gatewayApiKey: "test-gateway-key",
    dataDir: "/tmp/week06-agent-test",
    piAgentDir: "/tmp/week06-pi-agent-test",
    piModelsPath: "/tmp/week06-agent-models.json",
    piModelProvider: "litellm",
    piModelId: "deepseek-flash",
    maxConcurrency: 4,
    maxQueueSize: 100,
    waitTimeoutMaxMs: 120_000,
    runTimeoutMs: 300_000,
    logLevel: "silent",
    ...overrides,
  };
}

export class ImmediateExecutor implements RunExecutor {
  calls = 0;

  constructor(
    private readonly result: PiRunResult = {
      output: "这是一次测试回答。",
      usage: { input: 10, output: 5 },
    },
  ) {}

  async run(_prompt: string, hooks?: PiRunHooks): Promise<PiRunResult> {
    this.calls += 1;
    hooks?.onDelta?.("这是一次", 0);
    hooks?.onDelta?.("测试回答。", 0);
    return this.result;
  }
}

export class ControlledExecutor implements RunExecutor {
  calls = 0;
  private releaseRun: (() => void) | undefined;
  private readonly releasePromise: Promise<void>;
  private readonly startedPromise: Promise<void>;
  private markStarted: (() => void) | undefined;

  constructor(
    private readonly output = "流式测试回答。",
    private readonly failure?: Error,
  ) {
    this.releasePromise = new Promise((resolve) => {
      this.releaseRun = resolve;
    });
    this.startedPromise = new Promise((resolve) => {
      this.markStarted = resolve;
    });
  }

  async run(_prompt: string, hooks?: PiRunHooks): Promise<PiRunResult> {
    this.calls += 1;
    this.markStarted?.();
    await this.releasePromise;
    if (this.failure) {
      throw this.failure;
    }
    hooks?.onDelta?.(this.output, 0);
    return {
      output: this.output,
      usage: { input: 10, output: 5 },
    };
  }

  async waitUntilStarted(): Promise<void> {
    await this.startedPromise;
  }

  release(): void {
    this.releaseRun?.();
  }
}

export interface TestHarness {
  app: FastifyInstance;
  service: RunService;
  store: RunStore;
  events: RunEventStore;
  hub: RunEventHub;
  queue: RunQueue;
  metrics: AgentMetrics;
  executor: RunExecutor;
  root: string;
  close(): Promise<void>;
}

export async function createHarness(
  executor: RunExecutor,
  configOverrides: Partial<AgentConfig> = {},
): Promise<TestHarness> {
  const root = await mkdtemp(path.join(os.tmpdir(), "week06-agent-"));
  const config = testConfig({
    dataDir: root,
    ...configOverrides,
  });
  const runsDir = path.join(root, "runs");
  const store = new RunStore(runsDir);
  const events = new RunEventStore(runsDir);
  const hub = new RunEventHub();
  const queue = new RunQueue(config.maxConcurrency, config.maxQueueSize);
  const metrics = new AgentMetrics(() => queue.stats());
  const service = new RunService({
    store,
    events,
    hub,
    queue,
    executor,
    observer: metrics,
  });
  await service.initialize();
  const app = createApp(config, { runs: service, events, hub, metrics });

  return {
    app,
    service,
    store,
    events,
    hub,
    queue,
    metrics,
    executor,
    root,
    async close() {
      await app.close();
      await service.shutdown();
      await rm(root, { recursive: true, force: true });
    },
  };
}
