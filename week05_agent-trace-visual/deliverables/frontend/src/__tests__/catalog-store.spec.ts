import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CatalogWarning,
  SessionListItem,
  TraceView
} from '@pi-trace-visual/shared';
import { useCatalogStore } from '../stores/catalog';
import { useTraceStore } from '../stores/trace';
import { createParallelTrace } from '../test/factories/trace-factory';

const sessionWarning: CatalogWarning = {
  code: 'TRACE_PARSE_FAILED',
  file: 'v1/sessions/session/broken.trace.json',
  message: 'Trace file is not valid JSON.'
};
const traceWarning: CatalogWarning = {
  code: 'UNSUPPORTED_TRACE_VERSION',
  file: 'v1/sessions/session/future.trace.json',
  message: 'Trace schema version is not supported.'
};
const session: SessionListItem = {
  id: 'session',
  name: 'Session',
  cwdSummary: '<workspace>',
  traceCount: 1,
  lastActivityAt: null
};
const trace: TraceView = createParallelTrace();

vi.mock('../api/traces', () => ({
  getWorkspaces: vi.fn(async () => []),
  getSessions: vi.fn(async () => ({
    items: [session],
    catalogWarnings: [sessionWarning]
  })),
  getSessionTraces: vi.fn(async () => ({
    items: [],
    catalogWarnings: [sessionWarning, traceWarning]
  })),
  getTrace: vi.fn(async () => ({
    trace,
    catalogWarnings: [traceWarning]
  }))
}));

describe('catalog warning stores', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('merges and deduplicates catalog warnings across catalog requests', async () => {
    const store = useCatalogStore();

    await store.load();
    await store.selectSession('session');

    expect(store.catalogWarnings).toEqual([sessionWarning, traceWarning]);
  });

  it('clears trace warnings when a trace is reset', async () => {
    const store = useTraceStore();

    await store.load(trace.traceId);
    expect(store.catalogWarnings).toEqual([traceWarning]);

    store.reset();
    expect(store.catalogWarnings).toEqual([]);
  });
});
