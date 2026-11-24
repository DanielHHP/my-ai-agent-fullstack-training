import { describe, expect, it } from 'vitest';
import {
  createToolFoldSnapshot,
  filterCalls,
  filterPreset,
  filtersForPreset,
  hasActiveCallFilter,
  resultScopeLabel
} from '../features/call/call-view';
import { createTask003InteractionTrace } from './fixtures/trace-fixtures';

describe('call search and filters', () => {
  const trace = createTask003InteractionTrace();

  it.each([
    ['deepseek', ['model-1']],
    ['deepseek-flash', ['model-1']],
    ['README content', ['tool-read']],
    ['docs/README.md', ['model-1', 'tool-read']],
    ['npm test', ['tool-shell']],
    ['summarize results', ['model-2']],
    ['tests passed', ['tool-shell']],
    ['EACCES', ['tool-failed']]
  ])('searches every required field: %s', (query, expectedIds) => {
    const results = filterCalls(trace.calls, {
      types: [],
      statuses: [],
      query
    });

    expect(results.map((call) => call.id)).toEqual(expectedIds);
  });

  it('combines type and status filters and returns zero results safely', () => {
    const failedTools = filterCalls(trace.calls, {
      types: ['tool'],
      statuses: ['failed'],
      query: ''
    });
    const cancelledModels = filterCalls(trace.calls, {
      types: ['model'],
      statuses: ['cancelled'],
      query: ''
    });

    expect(failedTools.map((call) => call.id)).toEqual(['tool-failed']);
    expect(cancelledModels).toEqual([]);
  });

  it('maps one-click filter presets and labels result scope', () => {
    expect(filtersForPreset('model')).toEqual({
      types: ['model'],
      statuses: []
    });
    expect(filtersForPreset('failed')).toEqual({
      types: [],
      statuses: ['failed']
    });
    expect(filterPreset(['tool'], [])).toBe('tool');
    expect(filterPreset([], ['cancelled'])).toBe('cancelled');
    expect(filterPreset([], ['success'])).toBe('custom');
    expect(
      hasActiveCallFilter({ types: [], statuses: [], query: '  ' })
    ).toBe(false);
    expect(resultScopeLabel(3, 5, true)).toBe('局部结果 3 / 全部 5');
    expect(resultScopeLabel(5, 5, false)).toBe('全量结果 5');
  });

  it('stores the expanded tool collection and selected call for restoration', () => {
    const snapshot = createToolFoldSnapshot(trace.calls, 'tool-read');
    const unrelatedSnapshot = createToolFoldSnapshot(trace.calls, 'model-1');

    expect(snapshot).toEqual({
      callIds: ['tool-read', 'tool-shell', 'tool-failed'],
      selectedCallId: 'tool-read'
    });
    expect(unrelatedSnapshot.selectedCallId).toBeNull();
  });
});
