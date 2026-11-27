import assert from "node:assert/strict";
import test from "node:test";

import { createApp } from "../src/app.js";
import type { AgentConfig } from "../src/config.js";

const testConfig: AgentConfig = {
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
};

test("GET /health reports ok", async (t) => {
  const app = createApp(testConfig);
  t.after(() => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/health",
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
});
