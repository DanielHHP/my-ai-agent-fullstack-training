import assert from "node:assert/strict";
import test from "node:test";

import type { AgentSessionEvent } from "@earendil-works/pi-coding-agent";

import {
  extractAssistantText,
  mapPiEvent,
} from "../src/pi/event-mapper.js";
import {
  PiEmptyAnswerError,
  PiRunner,
  PiRunTimeoutError,
  type PiSession,
} from "../src/pi/runtime.js";

class FakeSession implements PiSession {
  private listener: ((event: AgentSessionEvent) => void) | undefined;
  disposed = false;
  aborted = false;

  constructor(
    private readonly behavior: "success" | "empty" | "timeout",
  ) {}

  subscribe(listener: (event: AgentSessionEvent) => void): () => void {
    this.listener = listener;
    return () => {
      this.listener = undefined;
    };
  }

  async prompt(): Promise<void> {
    if (this.behavior === "success") {
      this.listener?.({
        type: "message_update",
        usage: {
          input: 1,
          output: 1,
        },
        assistantMessageEvent: {
          type: "text_delta",
          contentIndex: 0,
          delta: "幂等是",
        },
      } as AgentSessionEvent);
      this.listener?.({
        type: "message_end",
        message: {
          role: "assistant",
          content: [{ type: "text", text: "幂等是重复执行结果一致。" }],
          usage: {
            input: 1,
            output: 2,
          },
        },
      } as AgentSessionEvent);
      return;
    }
    if (this.behavior === "empty") {
      return;
    }
    await new Promise<void>(() => undefined);
  }

  async abort(): Promise<void> {
    this.aborted = true;
  }

  dispose(): void {
    this.disposed = true;
  }

  getLastAssistantText(): string | undefined {
    if (this.behavior === "success") {
      return "幂等是重复执行结果一致。";
    }
    return undefined;
  }
}

test("PI event mapper extracts text deltas and authoritative messages", () => {
  assert.deepEqual(
    mapPiEvent({
      type: "message_update",
      usage: { input: 1 },
      assistantMessageEvent: {
        type: "text_delta",
        contentIndex: 0,
        delta: "hello",
      },
    } as AgentSessionEvent),
    {
      kind: "text-delta",
      contentIndex: 0,
      delta: "hello",
    },
  );

  assert.equal(
    extractAssistantText({
      content: [
        { type: "text", text: "hello " },
        { type: "text", text: "world" },
      ],
    }),
    "hello world",
  );
});

test("PI runner emits deltas and returns the final answer", async () => {
  const session = new FakeSession("success");
  const runner = new PiRunner(async () => session, 1_000);
  const deltas: string[] = [];

  const result = await runner.run("question", {
    onDelta: (delta) => deltas.push(delta),
  });

  assert.deepEqual(deltas, ["幂等是"]);
  assert.equal(result.output, "幂等是重复执行结果一致。");
  assert.deepEqual(result.usage, {
    input: 1,
    output: 2,
  });
  assert.equal(session.disposed, true);
});

test("PI runner rejects empty answers and disposes the session", async () => {
  const session = new FakeSession("empty");
  const runner = new PiRunner(async () => session, 1_000);

  await assert.rejects(() => runner.run("question"), PiEmptyAnswerError);
  assert.equal(session.disposed, true);
});

test("PI runner aborts and rejects after the run timeout", async () => {
  const session = new FakeSession("timeout");
  const runner = new PiRunner(async () => session, 5);

  await assert.rejects(() => runner.run("question"), PiRunTimeoutError);
  assert.equal(session.aborted, true);
  assert.equal(session.disposed, true);
});
