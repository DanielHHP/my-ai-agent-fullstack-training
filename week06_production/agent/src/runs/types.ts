export const RUN_STATUSES = [
  "queued",
  "running",
  "completed",
  "failed",
] as const;

export type RunStatus = (typeof RUN_STATUSES)[number];

export interface RunError {
  code: string;
  message: string;
}

export interface RunRecord {
  runId: string;
  tenant: string;
  input: string;
  status: RunStatus;
  output: string;
  error: RunError | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
}

export interface RunResponse {
  run_id: string;
  tenant: string;
  status: RunStatus;
  output: string;
  error: RunError | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  events_url: string;
}

export function isTerminalStatus(status: RunStatus): boolean {
  return status === "completed" || status === "failed";
}

export function assertStatusTransition(
  current: RunStatus,
  next: RunStatus,
): void {
  const valid =
    (current === "queued" && next === "running") ||
    (current === "queued" && next === "failed") ||
    (current === "running" &&
      (next === "completed" || next === "failed"));

  if (!valid) {
    throw new Error(`Invalid run status transition: ${current} -> ${next}`);
  }
}

export function createQueuedRun(input: {
  runId: string;
  tenant: string;
  prompt: string;
  now?: string;
}): RunRecord {
  const now = input.now ?? new Date().toISOString();
  return {
    runId: input.runId,
    tenant: input.tenant,
    input: input.prompt,
    status: "queued",
    output: "",
    error: null,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
    durationMs: null,
  };
}

export function toRunResponse(run: RunRecord): RunResponse {
  return {
    run_id: run.runId,
    tenant: run.tenant,
    status: run.status,
    output: run.output,
    error: run.error,
    created_at: run.createdAt,
    updated_at: run.updatedAt,
    started_at: run.startedAt,
    finished_at: run.finishedAt,
    duration_ms: run.durationMs,
    events_url: `/v1/runs/${run.runId}/events`,
  };
}
