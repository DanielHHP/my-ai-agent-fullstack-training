import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  createPiSessionFactory,
  PiRunner,
} from "../src/pi/runtime.js";
import { testConfig } from "./helpers.js";

test("PI SDK executes a prompt through an OpenAI-compatible gateway", async (t) => {
  let receivedAuthorization = "";
  let receivedModel = "";
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) {
      body += chunk.toString();
    }
    receivedAuthorization = request.headers.authorization ?? "";
    const payload = JSON.parse(body) as { model?: string };
    receivedModel = payload.model ?? "";

    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    response.write(
      `data: ${JSON.stringify({
        id: "chatcmpl-test",
        object: "chat.completion.chunk",
        created: 1,
        model: "deepseek-flash",
        choices: [
          {
            index: 0,
            delta: { role: "assistant", content: "PI" },
            finish_reason: null,
          },
        ],
      })}\n\n`,
    );
    response.write(
      `data: ${JSON.stringify({
        id: "chatcmpl-test",
        object: "chat.completion.chunk",
        created: 1,
        model: "deepseek-flash",
        choices: [
          {
            index: 0,
            delta: { content: " SDK 调用成功。" },
            finish_reason: null,
          },
        ],
      })}\n\n`,
    );
    response.write(
      `data: ${JSON.stringify({
        id: "chatcmpl-test",
        object: "chat.completion.chunk",
        created: 1,
        model: "deepseek-flash",
        choices: [
          {
            index: 0,
            delta: {},
            finish_reason: "stop",
          },
        ],
        usage: {
          prompt_tokens: 8,
          completion_tokens: 4,
          total_tokens: 12,
        },
      })}\n\n`,
    );
    response.end("data: [DONE]\n\n");
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const root = await mkdtemp(path.join(os.tmpdir(), "week06-pi-sdk-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const modelsPath = path.join(root, "models.json");
  const agentDir = path.join(root, "agent");
  await mkdir(agentDir, { recursive: true });
  await writeFile(
    modelsPath,
    JSON.stringify({
      providers: {
        litellm: {
          baseUrl: `http://127.0.0.1:${address.port}/v1`,
          api: "openai-completions",
          apiKey: "test-gateway-key",
          authHeader: true,
          models: [
            {
              id: "deepseek-flash",
              name: "DeepSeek Flash Test",
              input: ["text"],
              maxTokens: 128,
            },
          ],
        },
      },
    }),
  );

  const createSession = await createPiSessionFactory(
    testConfig({
      piModelsPath: modelsPath,
      piAgentDir: agentDir,
      piModelProvider: "litellm",
      piModelId: "deepseek-flash",
    }),
  );
  const deltas: string[] = [];
  const result = await new PiRunner(createSession, 5_000).run(
    "请回复测试结果",
    {
      onDelta: (delta) => deltas.push(delta),
    },
  );

  assert.equal(receivedAuthorization, "Bearer test-gateway-key");
  assert.equal(receivedModel, "deepseek-flash");
  assert.deepEqual(deltas, ["PI", " SDK 调用成功。"]);
  assert.equal(result.output, "PI SDK 调用成功。");
});
