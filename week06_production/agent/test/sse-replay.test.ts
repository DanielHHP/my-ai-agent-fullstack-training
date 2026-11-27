import assert from "node:assert/strict";
import test from "node:test";

import { ControlledExecutor, createHarness } from "./helpers.js";

test("SSE replays only events after Last-Event-ID", async (t) => {
  const executor = new ControlledExecutor("重放测试回答。");
  const harness = await createHarness(executor);
  t.after(async () => {
    executor.release();
    await harness.close();
  });

  const address = await harness.app.listen({
    host: "127.0.0.1",
    port: 0,
  });
  const created = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: { input: "replay", tenant: "demo" },
  });
  const runId = created.json().run_id as string;

  const firstResponse = await fetch(`${address}/v1/runs/${runId}/events`);
  const firstReader = firstResponse.body?.getReader();
  assert.ok(firstReader);
  const decoder = new TextDecoder();
  let firstStream = "";
  let released = false;
  while (!firstStream.includes("event: run.completed")) {
    const next = await firstReader.read();
    if (next.done) {
      break;
    }
    firstStream += decoder.decode(next.value, { stream: true });
    if (!released && firstStream.includes("event: run.snapshot")) {
      released = true;
      executor.release();
    }
  }
  assert.match(firstStream, /event: run.status/);

  const events = await harness.events.readAfter(runId, 0);
  const completed = events.find((event) => event.type === "run.completed");
  assert.ok(completed);
  const previousEvent = events.find(
    (event) => event.id === completed.id - 1,
  );
  assert.ok(previousEvent);

  const replayResponse = await fetch(`${address}/v1/runs/${runId}/events`, {
    headers: {
      "Last-Event-ID": String(previousEvent.id),
    },
  });
  const replayText = await replayResponse.text();
  assert.match(replayText, /event: run.snapshot/);
  assert.match(replayText, new RegExp(`id: ${completed.id}`));
  assert.doesNotMatch(
    replayText,
    new RegExp(`id: ${previousEvent.id}\\n`),
  );

  const terminalResponse = await fetch(
    `${address}/v1/runs/${runId}/events`,
  );
  const terminalText = await terminalResponse.text();
  assert.match(terminalText, /event: run.snapshot/);
  assert.match(terminalText, /event: run.status/);
  assert.match(terminalText, /event: run.delta/);
  assert.match(terminalText, /event: run.completed/);
});
