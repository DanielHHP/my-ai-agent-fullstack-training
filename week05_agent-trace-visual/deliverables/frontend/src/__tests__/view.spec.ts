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
});
