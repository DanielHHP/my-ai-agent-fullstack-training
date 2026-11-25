import type { AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CatalogWarning } from '@pi-trace-visual/shared';
import { apiClient } from '../api/client';
import {
  extractCatalogWarnings,
  getSessionTraces,
  getSessions,
  getTrace
} from '../api/traces';
import { createParallelTrace } from '../test/factories/trace-factory';

const warning: CatalogWarning = {
  code: 'TRACE_PARSE_FAILED',
  file: 'v1/sessions/session/broken.trace.json',
  message: 'Trace file is not valid JSON.'
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('catalog-aware API responses', () => {
  it('preserves warnings from the session list', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        data: { items: [] },
        meta: { catalogWarnings: [warning] }
      }
    } as AxiosResponse);

    const result = await getSessions();

    expect(result.items).toEqual([]);
    expect(result.catalogWarnings).toEqual([warning]);
  });

  it('preserves warnings from a session trace list', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        data: { items: [] },
        meta: { catalogWarnings: [warning] }
      }
    } as AxiosResponse);

    const result = await getSessionTraces('session');

    expect(result.catalogWarnings).toEqual([warning]);
  });

  it('preserves warnings with trace details and tolerates missing metadata', async () => {
    const trace = createParallelTrace();
    const getMock = vi.spyOn(apiClient, 'get');
    getMock.mockResolvedValueOnce({
      data: {
        data: trace,
        meta: { catalogWarnings: [warning] }
      }
    } as AxiosResponse);
    getMock.mockResolvedValueOnce({
      data: {
        data: trace
      }
    } as AxiosResponse);

    const withWarnings = await getTrace(trace.traceId);
    const withoutMeta = await getTrace(trace.traceId);

    expect(withWarnings.trace.traceId).toBe(trace.traceId);
    expect(withWarnings.catalogWarnings).toEqual([warning]);
    expect(withoutMeta.catalogWarnings).toEqual([]);
  });

  it('drops malformed warning payloads', () => {
    expect(
      extractCatalogWarnings([{ code: 'ONLY_CODE' }, null, 'invalid'])
    ).toEqual([]);
    expect(extractCatalogWarnings(undefined)).toEqual([]);
  });
});
