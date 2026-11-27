import path from "node:path";

import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { AgentMetrics } from "./observability/metrics.js";
import { createPiSessionFactory, PiRunner } from "./pi/runtime.js";
import { RunEventHub, RunEventStore } from "./runs/events.js";
import { RunQueue } from "./runs/queue.js";
import { RunService } from "./runs/service.js";
import { RunStore } from "./runs/store.js";

const config = loadConfig();
const runsDir = path.join(config.dataDir, "runs");
const store = new RunStore(runsDir);
const events = new RunEventStore(runsDir);
const hub = new RunEventHub();
const queue = new RunQueue(config.maxConcurrency, config.maxQueueSize);
const metrics = new AgentMetrics(() => queue.stats());
const createSession = await createPiSessionFactory(config);
const runs = new RunService({
  store,
  events,
  hub,
  queue,
  executor: new PiRunner(createSession, config.runTimeoutMs),
  observer: metrics,
});
await runs.initialize();

const app = createApp(config, { runs, events, hub, metrics });

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "shutting down");
  await app.close();
  await runs.shutdown();
  process.exit(0);
}

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error, "failed to start agent");
  process.exit(1);
}
