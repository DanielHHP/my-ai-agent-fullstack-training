export * from '@pi-trace-visual/shared';

export interface TraceCatalogEntry {
  traceId: string;
  sessionId: string;
  filePath: string;
  modifiedAtMs: number;
  size: number;
}
