import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useViewStore } from '../stores/view';

describe('view store scaffold', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('starts in duration mode with tool call folding disabled', () => {
    const store = useViewStore();

    expect(store.timeMode).toBe('duration');
    expect(store.foldMode).toBe('turn');
    expect(store.query).toBe('');
  });

  it('updates modes, filters, and zoom independently', () => {
    const store = useViewStore();

    store.setTimeMode('equal-step');
    store.setFoldMode('tool-call');
    store.query = 'read';
    store.types = ['tool'];
    store.statuses = ['failed'];
    store.isPartialResult = true;
    store.zeroResult = true;
    store.zoomIn();
    store.zoomIn();

    expect(store.timeMode).toBe('equal-step');
    expect(store.foldMode).toBe('tool-call');
    expect(store.zoom).toBe(2);

    store.zoomOut();
    expect(store.zoom).toBe(1.5);
    store.setZoom(99);
    expect(store.zoom).toBe(4);
    store.setZoom(-10);
    expect(store.zoom).toBe(1);

    store.resetFilters();
    expect(store.query).toBe('');
    expect(store.types).toEqual([]);
    expect(store.statuses).toEqual([]);
    expect(store.isPartialResult).toBe(false);
    expect(store.zeroResult).toBe(false);
  });
});
