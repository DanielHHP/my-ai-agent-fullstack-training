import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useViewStore } from '../stores/view';
import { filterCalls } from '../features/call/call-view';
import {
  calculateTimelineLayout,
  deriveTraceSummary
} from '../features/trace/trace-data';
import { createTask003InteractionTrace } from './fixtures/trace-fixtures';

describe('TASK-003 combined interaction state', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('combines search, folding, time mode, and selected detail independently', () => {
    const trace = createTask003InteractionTrace();
    const summaryBefore = deriveTraceSummary(trace);
    const store = useViewStore();

    store.query = 'README content';
    store.setTimeMode('equal-step');
    store.setFoldMode('tool-call');
    store.collapseAllToolGroups(trace, 'tool-read');

    const visible = filterCalls(trace.calls, {
      types: store.types,
      statuses: store.statuses,
      query: store.query
    });
    const layout = calculateTimelineLayout(trace, store.timeMode, visible);
    const snapshot = store.toolFoldSnapshots.get('turn-1');

    expect(visible.map((call) => call.id)).toEqual(['tool-read']);
    expect(layout.calls).toHaveLength(1);
    expect(layout.bounds.durationMs).toBe(2_500);
    expect(store.collapsedToolTurnIds.has('turn-1')).toBe(true);
    expect(snapshot?.selectedCallId).toBe('tool-read');
    expect(deriveTraceSummary(trace)).toEqual(summaryBefore);

    const restored = store.expandToolGroup('turn-1');
    expect(restored?.selectedCallId).toBe('tool-read');
    expect(store.timeMode).toBe('equal-step');
    expect(store.query).toBe('README content');
    expect(store.foldMode).toBe('tool-call');
  });
});
