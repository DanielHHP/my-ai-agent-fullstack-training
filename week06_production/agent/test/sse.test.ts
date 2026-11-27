import assert from "node:assert/strict";
import test from "node:test";

import { ControlledExecutor, createHarness } from "./helpers.js";

test("SSE streams snapshot, delta and completion and closes at terminal state", async (t) => {
  const executor = new ControlledExecutor("流式测试回答。");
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
    payload: { input: "stream", tenant: "demo" },
  });
  const runId = created.json().run_id as string;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  t.after(() => clearTimeout(timeout));
  const response = await fetch(`${address}/v1/runs/${runId}/events`, {
    signal: controller.signal,
  });
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /text\/event-stream/,
  );
  assert.ok(response.body);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let stream = "";
  let released = false;
  while (!stream.includes("event: run.completed")) {
    const next = await reader.read();
    if (next.done) {
      break;
    }
    stream += decoder.decode(next.value, { stream: true });
    if (!released && stream.includes("event: run.snapshot")) {
      released = true;
      executor.release();
    }
  }

  assert.match(stream, /event: run.snapshot/);
  assert.match(stream, /event: run.status/);
  assert.match(stream, /event: run.delta/);
  assert.match(stream, /event: run.completed/);
  assert.match(stream, /流式测试回答。/);
  assert.match(stream, /id: \d+/);
});
