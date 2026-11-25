import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTraceStore } from '../stores/trace';
import { createInteractionTrace } from '../test/factories/trace-factory';

const apiMocks = vi.hoisted(() => ({
  getExampleTrace: vi.fn(),
  getTrace: vi.fn()
}));

vi.mock('../api/traces', () => ({
  getExampleTrace: apiMocks.getExampleTrace,
  getTrace: apiMocks.getTrace
}));

describe('trace store example loading', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiMocks.getExampleTrace.mockReset();
    apiMocks.getTrace.mockReset();
  });

  it('loads only the bundled example endpoint', async () => {
    const example = createInteractionTrace();
    example.isExample = true;
    example.traceId = 'example-default';
    apiMocks.getExampleTrace.mockResolvedValue(example);
    const store = useTraceStore();

    const loaded = await store.loadExample();

    expect(loaded?.isExample).toBe(true);
    expect(store.status).toBe('ready');
    expect(apiMocks.getExampleTrace).toHaveBeenCalledTimes(1);
    expect(apiMocks.getTrace).not.toHaveBeenCalled();
  });

  it('keeps an example loading error distinct from a real Trace error', async () => {
    apiMocks.getExampleTrace.mockRejectedValue(new Error('invalid'));
    const store = useTraceStore();

    expect(await store.loadExample()).toBeNull();
    expect(store.status).toBe('failed');
    expect(store.error?.code).toBe('EXAMPLE_LOAD_FAILED');
    expect(apiMocks.getTrace).not.toHaveBeenCalled();
  });
});
