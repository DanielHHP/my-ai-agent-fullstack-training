import { describe, expect, it } from 'vitest';
import { createParallelTrace } from '../test/factories/trace-factory';
import {
  derivePageState,
  type PageStateInput
} from '../features/trace/page-state';

const readyInput: PageStateInput = {
  catalogStatus: 'ready',
  sessionCount: 1,
  traceListStatus: 'ready',
  traceListCount: 1,
  traceStatus: 'ready',
  trace: createParallelTrace(),
  isExampleRoute: false
};

describe('derivePageState', () => {
  it('returns loading while the catalog is loading', () => {
    expect(
      derivePageState({ ...readyInput, catalogStatus: 'loading' })
    ).toBe('loading');
  });

  it('returns empty when no sessions exist', () => {
    expect(
      derivePageState({
        ...readyInput,
        sessionCount: 0,
        traceListCount: 0,
        trace: null
      })
    ).toBe('empty');
  });

  it('returns failed for catalog errors without falling back to empty', () => {
    expect(
      derivePageState({
        ...readyInput,
        catalogStatus: 'failed',
        trace: null
      })
    ).toBe('failed');
  });

  it('returns partial when a trace has partial completeness', () => {
    const partialTrace = {
      ...createParallelTrace(),
      completeness: 'partial' as const
    };
    expect(
      derivePageState({
        ...readyInput,
        traceStatus: 'partial',
        trace: partialTrace
      })
    ).toBe('partial');
  });

  it('returns ready for complete loaded data', () => {
    expect(derivePageState(readyInput)).toBe('ready');
  });

  it('loads the default example independently from the catalog', () => {
    expect(
      derivePageState({
        ...readyInput,
        isExampleRoute: true,
        catalogStatus: 'idle',
        traceStatus: 'loading',
        trace: null
      })
    ).toBe('loading');

    expect(
      derivePageState({
        ...readyInput,
        isExampleRoute: true,
        catalogStatus: 'idle'
      })
    ).toBe('ready');
  });

  it('distinguishes a failed Trace list from an empty Session', () => {
    expect(
      derivePageState({
        ...readyInput,
        traceListStatus: 'failed',
        traceStatus: 'idle',
        trace: null
      })
    ).toBe('failed');
  });

  it('returns loading while a selected Session trace list is pending', () => {
    expect(
      derivePageState({
        ...readyInput,
        traceListStatus: 'loading',
        traceStatus: 'idle',
        trace: null
      })
    ).toBe('loading');
  });

  it('returns empty when the selected Session has no readable traces', () => {
    expect(
      derivePageState({
        ...readyInput,
        traceListCount: 0,
        traceStatus: 'empty',
        trace: null
      })
    ).toBe('empty');
  });
});
