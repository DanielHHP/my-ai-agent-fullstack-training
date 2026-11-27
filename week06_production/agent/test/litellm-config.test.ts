import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const projectRoot = path.resolve(import.meta.dirname, "../..");

test("LiteLLM config routes deepseek-flash to DeepSeek with isolated key", async () => {
  const content = await readFile(
    path.join(projectRoot, "config/litellm/config.yaml"),
    "utf8",
  );

  assert.match(content, /model_name: deepseek-flash/);
  assert.match(content, /model: openai\/deepseek-flash/);
  assert.match(content, /api_base: https:\/\/api\.deepseek\.com/);
  assert.match(content, /api_key: os\.environ\/OPENAI_API_KEY/);
  assert.match(content, /master_key: os\.environ\/LITELLM_MASTER_KEY/);
  assert.doesNotMatch(content, /sk-[A-Za-z0-9]{20,}/);
});

test("PI model config points at the LiteLLM service name", async () => {
  const content = await readFile(
    path.join(projectRoot, "config/pi/models.json"),
    "utf8",
  );
  const parsed = JSON.parse(content) as {
    providers: {
      litellm: {
        baseUrl: string;
        apiKey: string;
        models: Array<{ id: string; maxTokens: number }>;
      };
    };
  };

  assert.equal(
    parsed.providers.litellm.baseUrl,
    "http://gateway:4000/v1",
  );
  assert.equal(parsed.providers.litellm.apiKey, "$GATEWAY_API_KEY");
  assert.deepEqual(parsed.providers.litellm.models, [
    {
      id: "deepseek-flash",
      name: "DeepSeek Flash via LiteLLM",
      input: ["text"],
      contextWindow: 128000,
      maxTokens: 2048,
      samplingParams: {
        temperature: 0.2,
      },
    },
  ]);
});
