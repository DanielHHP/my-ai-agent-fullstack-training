import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useViewStore } from '../stores/view';
import { createTask003InteractionTrace } from './fixtures/trace-fixtures';

describe('fold state', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('folds each Turn independently without changing time mode', () => {
    const store = useViewStore();

    store.setTimeMode('equal-step');
    store.toggleTurnFold('turn-1');

    expect([...store.foldedTurnIds]).toEqual(['turn-1']);
    expect(store.timeMode).toBe('equal-step');

    store.toggleTurnFold('turn-2');
    expect([...store.foldedTurnIds]).toEqual(['turn-1', 'turn-2']);

    store.toggleTurnFold('turn-1');
    expect([...store.foldedTurnIds]).toEqual(['turn-2']);
  });

  it('captures and restores one tool group snapshot without expanding all groups', () => {
    const store = useViewStore();
    const trace = createTask003InteractionTrace();

    store.collapseAllToolGroups(trace, 'tool-shell');
    expect([...store.collapsedToolTurnIds]).toEqual(['turn-1']);
    expect(store.toolFoldSnapshots.get('turn-1')).toEqual({
      callIds: ['tool-read', 'tool-shell', 'tool-failed'],
      selectedCallId: 'tool-shell'
    });

    const restored = store.expandToolGroup('turn-1');
    expect(restored?.selectedCallId).toBe('tool-shell');
    expect(store.collapsedToolTurnIds.has('turn-1')).toBe(false);
  });

  it('clears query, filters and folds when switching Trace but keeps view modes', () => {
    const store = useViewStore();

    store.setTimeMode('equal-step');
    store.setFoldMode('tool-call');
    store.query = 'read';
    store.types = ['tool'];
    store.statuses = ['failed'];
    store.toggleTurnFold('turn-1');
    store.collapseAllToolGroups(
      createTask003InteractionTrace(),
      'tool-read'
    );

    store.resetForTrace();

    expect(store.query).toBe('');
    expect(store.types).toEqual([]);
    expect(store.statuses).toEqual([]);
    expect(store.foldedTurnIds.size).toBe(0);
    expect(store.collapsedToolTurnIds.size).toBe(0);
    expect(store.timeMode).toBe('equal-step');
    expect(store.foldMode).toBe('tool-call');
  });

  it('sets one-click filters and clears only tool-group folds', () => {
    const store = useViewStore();
    store.setFilterPreset('unknown');
    expect(store.types).toEqual([]);
    expect(store.statuses).toEqual(['unknown']);

    store.collapseAllToolGroups(
      createTask003InteractionTrace(),
      'tool-read'
    );
    store.toggleTurnFold('turn-1');
    store.clearToolGroupFolds();

    expect(store.collapsedToolTurnIds.size).toBe(0);
    expect(store.toolFoldSnapshots.size).toBe(0);
    expect(store.foldedTurnIds.has('turn-1')).toBe(true);
  });
});
