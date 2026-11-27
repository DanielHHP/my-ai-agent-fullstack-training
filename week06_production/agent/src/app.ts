import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";

import type { AgentConfig } from "./config.js";
import type { AgentMetrics } from "./observability/metrics.js";
import type { RunEventHub, RunEventStore } from "./runs/events.js";
import { RunQueueFullError } from "./runs/queue.js";
import type { RunService } from "./runs/service.js";
import {
  isTerminalStatus,
  toRunResponse,
  type RunRecord,
} from "./runs/types.js";

export interface AppDependencies {
  runs: RunService;
  events: RunEventStore;
  hub: RunEventHub;
  metrics: AgentMetrics;
}

interface CreateRunBody {
  input: string;
  tenant: string;
  wait_timeout_ms?: number;
}

interface RunParams {
  runId: string;
}

export function createApp(
  config: AgentConfig,
  dependencies?: AppDependencies,
): FastifyInstance {
  const app = Fastify({
    ajv: {
      customOptions: {
        removeAdditional: false,
      },
    },
    logger: {
      level: config.logLevel,
      redact: {
        paths: [
          "req.headers.authorization",
          "headers.authorization",
          "*.apiKey",
          "*.api_key",
        ],
        censor: "[REDACTED]",
      },
    },
  });

  app.get("/health", async () => ({ status: "ok" }));

  if (!dependencies) {
    return app;
  }

  app.get("/metrics", async (_request, reply) => {
    reply.header("Content-Type", dependencies.metrics.contentType);
    return dependencies.metrics.render();
  });

  app.post<{ Body: CreateRunBody }>(
    "/v1/runs",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["input", "tenant"],
          properties: {
            input: { type: "string", minLength: 1, maxLength: 100_000 },
            tenant: { type: "string", minLength: 1, maxLength: 200 },
            wait_timeout_ms: {
              type: "integer",
              minimum: 1,
              maximum: config.waitTimeoutMaxMs,
            },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        const prompt = request.body.input.trim();
        const tenant = request.body.tenant.trim();
        if (!prompt || !tenant) {
          return reply.code(400).send({
            error: {
              code: "INVALID_REQUEST",
              message: "input and tenant must not be blank",
            },
          });
        }
        const run = await dependencies.runs.createRun({
          prompt,
          tenant,
        });
        if (request.body.wait_timeout_ms === undefined) {
          return reply.code(202).send(toRunResponse(run));
        }

        const latest =
          (await dependencies.runs.waitForTerminal(
            run.runId,
            request.body.wait_timeout_ms,
          )) ?? run;
        return reply
          .code(isTerminalStatus(latest.status) ? 200 : 202)
          .send(toRunResponse(latest));
      } catch (error) {
        if (error instanceof RunQueueFullError) {
          return reply.code(429).send({
            error: {
              code: error.code,
              message: error.message,
            },
          });
        }
        throw error;
      }
    },
  );

  app.get<{ Params: RunParams }>(
    "/v1/runs/:runId",
    async (request, reply) => {
      const run = await dependencies.runs.getRun(request.params.runId);
      if (!run) {
        return reply.code(404).send(runNotFound());
      }
      return toRunResponse(run);
    },
  );

  app.get<{ Params: RunParams }>(
    "/v1/runs/:runId/events",
    async (request, reply) => {
      const initial = await dependencies.runs.getRun(request.params.runId);
      if (!initial) {
        return reply.code(404).send(runNotFound());
      }
      await streamRunEvents(
        request,
        reply,
        dependencies,
        initial,
      );
    },
  );

  app.setErrorHandler((error, request, reply) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "validation" in error &&
      error.validation
    ) {
      return reply.code(400).send({
        error: {
          code: "INVALID_REQUEST",
          message:
            error instanceof Error ? error.message : "Invalid request",
        },
      });
    }
    request.log.error(error, "request failed");
    return reply.code(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    });
  });

  return app;
}

function runNotFound(): { error: { code: string; message: string } } {
  return {
    error: {
      code: "RUN_NOT_FOUND",
      message: "Run not found",
    },
  };
}

async function streamRunEvents(
  request: FastifyRequest<{ Params: RunParams }>,
  reply: FastifyReply,
  dependencies: AppDependencies,
  initial: RunRecord,
): Promise<void> {
  reply.hijack();
  const response = reply.raw;
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  response.flushHeaders();
  dependencies.metrics.openSseConnection();

  let closed = false;
  let live = false;
  const sentIds = new Set<number>();
  const buffered: Parameters<Parameters<RunEventHub["subscribe"]>[1]>[0][] =
    [];

  const close = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    clearInterval(heartbeat);
    unsubscribe();
    dependencies.metrics.closeSseConnection();
    if (!response.writableEnded) {
      response.end();
    }
  };
  const writeEvent = (
    event: Parameters<Parameters<RunEventHub["subscribe"]>[1]>[0],
  ): void => {
    if (closed || sentIds.has(event.id)) {
      return;
    }
    sentIds.add(event.id);
    response.write(
      `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify({
        run_id: event.runId,
        occurred_at: event.createdAt,
        ...event.data,
      })}\n\n`,
    );
    if (event.type === "run.completed" || event.type === "run.failed") {
      setImmediate(close);
    }
  };

  const unsubscribe = dependencies.hub.subscribe(initial.runId, (event) => {
    if (live) {
      writeEvent(event);
    } else {
      buffered.push(event);
    }
  });
  const heartbeat = setInterval(() => {
    if (!closed) {
      response.write(
        `: heartbeat ${new Date().toISOString()}\n\n`,
      );
    }
  }, 15_000);

  response.on("close", close);

  const latest = (await dependencies.runs.getRun(initial.runId)) ?? initial;
  if (closed) {
    return;
  }
  response.write(
    `event: run.snapshot\ndata: ${JSON.stringify(toRunResponse(latest))}\n\n`,
  );

  const lastEventId =
    parseLastEventId(request.headers["last-event-id"]) ?? 0;
  const replay = await dependencies.events.readAfter(
    initial.runId,
    lastEventId,
  );
  if (closed) {
    return;
  }
  for (const event of replay) {
    writeEvent(event);
  }

  live = true;
  for (const event of buffered) {
    writeEvent(event);
  }

  if (isTerminalStatus(latest.status)) {
    setImmediate(close);
  }
}

function parseLastEventId(
  header: string | string[] | undefined,
): number | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw || !/^\d+$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}
