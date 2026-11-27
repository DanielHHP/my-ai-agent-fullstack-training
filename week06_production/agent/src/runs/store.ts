import { randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import type { RunRecord } from "./types.js";

export class RunStore {
  private readonly writeChains = new Map<string, Promise<void>>();

  constructor(private readonly rootDir: string) {}

  async initialize(): Promise<void> {
    await mkdir(this.rootDir, { recursive: true });
  }

  async create(run: RunRecord): Promise<void> {
    await this.save(run);
  }

  async get(runId: string): Promise<RunRecord | undefined> {
    try {
      const raw = await readFile(this.runPath(runId), "utf8");
      return JSON.parse(raw) as RunRecord;
    } catch (error) {
      if (isFileNotFound(error)) {
        return undefined;
      }
      throw error;
    }
  }

  async list(): Promise<RunRecord[]> {
    await this.initialize();
    const entries = await readdir(this.rootDir, { withFileTypes: true });
    const records = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => this.get(entry.name)),
    );

    return records
      .filter((record): record is RunRecord => record !== undefined)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async save(run: RunRecord): Promise<void> {
    const previous = this.writeChains.get(run.runId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(async () => {
        const dir = this.runDir(run.runId);
        await mkdir(dir, { recursive: true });
        const target = this.runPath(run.runId);
        const temporary = path.join(
          dir,
          `run.${process.pid}.${randomUUID()}.tmp`,
        );
        await writeFile(temporary, `${JSON.stringify(run, null, 2)}\n`, {
          mode: 0o600,
        });
        await rename(temporary, target);
      });

    this.writeChains.set(run.runId, next);
    try {
      await next;
    } finally {
      if (this.writeChains.get(run.runId) === next) {
        this.writeChains.delete(run.runId);
      }
    }
  }

  async delete(runId: string): Promise<void> {
    try {
      await unlink(this.runPath(runId));
      await unlink(path.join(this.runDir(runId), "events.jsonl")).catch(
        (error: unknown) => {
          if (!isFileNotFound(error)) {
            throw error;
          }
        },
      );
    } catch (error) {
      if (!isFileNotFound(error)) {
        throw error;
      }
    }
  }

  private runDir(runId: string): string {
    return path.join(this.rootDir, runId);
  }

  private runPath(runId: string): string {
    return path.join(this.runDir(runId), "run.json");
  }
}

function isFileNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
