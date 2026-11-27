import assert from "node:assert/strict";
import test from "node:test";

import {
  ControlledExecutor,
  createHarness,
  ImmediateExecutor,
} from "./helpers.js";

test("POST /v1/runs supports asynchronous completion and querying", async (t) => {
  const harness = await createHarness(new ImmediateExecutor());
  t.after(() => harness.close());

  const response = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: {
      input: "用一句话说明什么是幂等",
      tenant: "demo",
    },
  });

  assert.equal(response.statusCode, 202);
  const created = response.json<{
    run_id: string;
    status: string;
    output: string;
    events_url: string;
  }>();
  assert.equal(created.status, "queued");
  assert.equal(created.output, "");
  assert.equal(created.events_url, `/v1/runs/${created.run_id}/events`);

  const completed = await harness.service.waitForTerminal(
    created.run_id,
    1_000,
  );
  assert.equal(completed?.status, "completed");
  assert.equal(completed?.output, "这是一次测试回答。");

  const queried = await harness.app.inject({
    method: "GET",
    url: `/v1/runs/${created.run_id}`,
  });
  assert.equal(queried.statusCode, 200);
  assert.equal(queried.json().status, "completed");
  assert.equal(queried.json().output, "这是一次测试回答。");
});

test("POST /v1/runs waits for synchronous completion", async (t) => {
  const harness = await createHarness(new ImmediateExecutor());
  t.after(() => harness.close());

  const response = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: {
      input: "用一句话说明什么是幂等",
      tenant: "demo",
      wait_timeout_ms: 1_000,
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().status, "completed");
  assert.equal(response.json().output, "这是一次测试回答。");
});

test("synchronous wait timeout returns current state without cancelling the run", async (t) => {
  const executor = new ControlledExecutor();
  const harness = await createHarness(executor);
  t.after(async () => {
    executor.release();
    await harness.close();
  });

  const response = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: {
      input: "slow request",
      tenant: "demo",
      wait_timeout_ms: 5,
    },
  });

  assert.equal(response.statusCode, 202);
  const run = response.json<{
    run_id: string;
    status: string;
    output: string;
  }>();
  assert.equal(run.status, "running");
  assert.equal(run.output, "");

  executor.release();
  const completed = await harness.service.waitForTerminal(run.run_id, 1_000);
  assert.equal(completed?.status, "completed");
});

test("queue rejection returns 429 before creating a run or calling the executor", async (t) => {
  const executor = new ControlledExecutor();
  const harness = await createHarness(executor, {
    maxConcurrency: 1,
    maxQueueSize: 1,
  });
  t.after(async () => {
    executor.release();
    await harness.close();
  });

  const first = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: { input: "first", tenant: "demo" },
  });
  const second = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: { input: "second", tenant: "demo" },
  });
  await executor.waitUntilStarted();

  const rejected = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: { input: "third", tenant: "demo" },
  });

  assert.equal(first.statusCode, 202);
  assert.equal(second.statusCode, 202);
  assert.equal(rejected.statusCode, 429);
  assert.deepEqual(rejected.json(), {
    error: {
      code: "RUN_QUEUE_FULL",
      message: "Agent run queue is full",
    },
  });
  assert.equal(executor.calls, 1);
  assert.deepEqual(harness.queue.stats(), {
    running: 1,
    queued: 1,
    capacity: 2,
  });
});

test("unknown run returns a structured 404", async (t) => {
  const harness = await createHarness(new ImmediateExecutor());
  t.after(() => harness.close());

  const response = await harness.app.inject({
    method: "GET",
    url: "/v1/runs/not-found",
  });

  assert.equal(response.statusCode, 404);
  assert.equal(response.json().error.code, "RUN_NOT_FOUND");
});

test("unknown request fields are rejected instead of silently ignored", async (t) => {
  const harness = await createHarness(new ImmediateExecutor());
  t.after(() => harness.close());

  const response = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: {
      input: "unknown field",
      tenant: "demo",
      wait_timout_ms: 1_000,
    },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_REQUEST");
});

test("failed runs sanitize sensitive error text and expose metrics", async (t) => {
  const executor = {
    async run() {
      throw new Error(
        "upstream failed with Bearer fixture-only-credential-9f4c2e",
      );
    },
  };
  const harness = await createHarness(executor);
  t.after(() => harness.close());

  const response = await harness.app.inject({
    method: "POST",
    url: "/v1/runs",
    payload: {
      input: "fail",
      tenant: "demo",
      wait_timeout_ms: 1_000,
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().status, "failed");
  assert.doesNotMatch(response.body, /fixture-only-credential/);
  assert.match(response.json().error.message, /\[REDACTED\]/);

  const metrics = await harness.app.inject({
    method: "GET",
    url: "/metrics",
  });
  assert.equal(metrics.statusCode, 200);
  assert.match(
    metrics.body,
    /agent_runs_total\{status="failed",tenant="demo"\} 1/,
  );
  assert.match(metrics.body, /agent_run_duration_ms_count\{tenant="demo"\} 1/);
});
