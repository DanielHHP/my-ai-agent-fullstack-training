import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { RunQueue, RunQueueFullError } from "../src/runs/queue.js";
import { RunStore } from "../src/runs/store.js";
import {
  assertStatusTransition,
  createQueuedRun,
  toRunResponse,
} from "../src/runs/types.js";

test("run state machine only accepts valid terminal transitions", () => {
  assert.doesNotThrow(() => assertStatusTransition("queued", "running"));
  assert.doesNotThrow(() => assertStatusTransition("running", "completed"));
  assert.doesNotThrow(() => assertStatusTransition("running", "failed"));
  assert.doesNotThrow(() => assertStatusTransition("queued", "failed"));
  assert.throws(() => assertStatusTransition("completed", "running"));
  assert.throws(() => assertStatusTransition("queued", "completed"));
});

test("run store persists and returns run records", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "week06-runs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new RunStore(root);
  await store.initialize();

  const run = createQueuedRun({
    runId: "run-store-test",
    tenant: "demo",
    prompt: "hello",
    now: "2026-11-27T00:00:00.000Z",
  });
  await store.create(run);

  assert.deepEqual(await store.get(run.runId), run);
  assert.deepEqual(await store.list(), [run]);
  assert.equal(toRunResponse(run).events_url, "/v1/runs/run-store-test/events");

  const raw = await readFile(path.join(root, run.runId, "run.json"), "utf8");
  assert.match(raw, /"output": ""/);
});

test("run queue accepts four running plus one hundred queued runs", () => {
  const queue = new RunQueue(4, 100);
  const tickets = Array.from({ length: 104 }, (_, index) =>
    queue.reserve(`run-${index}`),
  );

  assert.equal(tickets.filter((ticket) => ticket.kind === "immediate").length, 4);
  assert.equal(tickets.filter((ticket) => ticket.kind === "queued").length, 100);
  assert.deepEqual(queue.stats(), {
    running: 4,
    queued: 100,
    capacity: 104,
  });
  assert.throws(() => queue.reserve("run-105"), RunQueueFullError);

  for (const ticket of tickets) {
    queue.cancel(ticket);
  }
  assert.deepEqual(queue.stats(), {
    running: 0,
    queued: 0,
    capacity: 104,
  });
});

test("run queue drains queued work in FIFO order", async () => {
  const queue = new RunQueue(1, 2);
  const order: string[] = [];
  let releaseFirst: (() => void) | undefined;
  const firstBlocked = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });

  const first = queue.reserve("first");
  queue.commit(first, async () => {
    order.push("first");
    await firstBlocked;
  });

  const second = queue.reserve("second");
  queue.commit(second, async () => {
    order.push("second");
  });

  const third = queue.reserve("third");
  queue.commit(third, async () => {
    order.push("third");
  });

  releaseFirst?.();
  await queue.waitForIdle();
  assert.deepEqual(order, ["first", "second", "third"]);
});
