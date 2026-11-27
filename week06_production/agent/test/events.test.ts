import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { RunEventStore } from "../src/runs/events.js";

test("run events are ordered, persisted and replayable after an id", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "week06-events-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new RunEventStore(root);
  await store.initialize();

  const first = await store.append("run-1", "run.status", {
    status: "queued",
  });
  const second = await store.append("run-1", "run.delta", {
    delta: "hello",
  });
  const third = await store.append("run-1", "run.completed", {
    output: "hello",
  });

  assert.deepEqual(
    [first.id, second.id, third.id],
    [1, 2, 3],
  );
  assert.deepEqual(
    (await store.readAfter("run-1", 1)).map((event) => event.id),
    [2, 3],
  );
  assert.equal(await store.latestId("run-1"), 3);

  const reloaded = new RunEventStore(root);
  const next = await reloaded.append("run-1", "run.delta", {
    delta: " again",
  });
  assert.equal(next.id, 4);
});
