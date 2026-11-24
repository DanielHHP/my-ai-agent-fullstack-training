import type { TraceCatalogEntry } from '../domain/index.js';

export class TraceCatalog {
  private readonly entries = new Map<string, TraceCatalogEntry>();

  list(): TraceCatalogEntry[] {
    return [...this.entries.values()];
  }

  get(traceId: string): TraceCatalogEntry | undefined {
    return this.entries.get(traceId);
  }

  // Business implementation is completed in TASK-001/TASK-002.
  add(entry: TraceCatalogEntry): void {
    this.entries.set(entry.traceId, entry);
  }
}
