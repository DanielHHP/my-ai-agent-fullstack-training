import assert from "node:assert/strict";
import test from "node:test";

import { ConfigError, loadConfig } from "../src/config.js";

test("loadConfig applies documented defaults", () => {
  const config = loadConfig({
    GATEWAY_API_KEY: "test-gateway-key",
  });

  assert.equal(config.host, "0.0.0.0");
  assert.equal(config.port, 8080);
  assert.equal(config.gatewayBaseUrl, "http://gateway:4000");
  assert.equal(config.dataDir, "/data");
  assert.equal(config.piAgentDir, "/data/.pi-agent");
  assert.equal(config.piModelsPath, "/app/config/pi/models.json");
  assert.equal(config.piModelProvider, "litellm");
  assert.equal(config.piModelId, "deepseek-flash");
  assert.equal(config.maxConcurrency, 4);
  assert.equal(config.maxQueueSize, 100);
  assert.equal(config.waitTimeoutMaxMs, 120_000);
  assert.equal(config.runTimeoutMs, 300_000);
});

test("loadConfig rejects a missing gateway key", () => {
  assert.throws(() => loadConfig({}), ConfigError);
});

test("loadConfig rejects invalid concurrency", () => {
  assert.throws(
    () =>
      loadConfig({
        GATEWAY_API_KEY: "test-gateway-key",
        AGENT_MAX_CONCURRENCY: "0",
      }),
    ConfigError,
  );
});
