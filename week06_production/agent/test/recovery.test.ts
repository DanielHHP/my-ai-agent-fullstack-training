import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { RunEventHub, RunEventStore } from "../src/runs/events.js";
import { RunQueue } from "../src/runs/queue.js";
import { RunService } from "../src/runs/service.js";
import { RunStore } from "../src/runs/store.js";
import { createQueuedRun } from "../src/runs/types.js";
import { ImmediateExecutor } from "./helpers.js";

test("startup marks interrupted running jobs failed and resumes queued jobs", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "week06-recovery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new RunStore(root);
  const events = new RunEventStore(root);
  await store.initialize();
  await events.initialize();

  const interrupted = createQueuedRun({
    runId: "interrupted",
    tenant: "demo",
    prompt: "old",
    now: "2026-11-27T00:00:00.000Z",
  });
  interrupted.status = "running";
  interrupted.startedAt = "2026-11-27T00:00:01.000Z";
  interrupted.updatedAt = "2026-11-27T00:00:01.000Z";
  await store.save(interrupted);

  const queued = createQueuedRun({
    runId: "queued",
    tenant: "demo",
    prompt: "new",
    now: "2026-11-27T00:00:02.000Z",
  });
  await store.save(queued);

  const queue = new RunQueue(1, 10);
  const service = new RunService({
    store,
    events,
    hub: new RunEventHub(),
    queue,
    executor: new ImmediateExecutor(),
  });
  await service.initialize();
  await queue.waitForIdle();

  const failed = await service.getRun("interrupted");
  assert.equal(failed?.status, "failed");
  assert.equal(failed?.error?.code, "RUN_INTERRUPTED");

  const completed = await service.getRun("queued");
  assert.equal(completed?.status, "completed");
  assert.equal(completed?.output, "这是一次测试回答。");
});
