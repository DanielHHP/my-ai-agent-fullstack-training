import type { TraceView } from '@pi-trace-visual/shared';

export type PageState = 'loading' | 'empty' | 'failed' | 'partial' | 'ready';

export interface PageStateInput {
  catalogStatus: 'idle' | 'loading' | 'ready' | 'failed';
  sessionCount: number;
  traceListStatus: 'idle' | 'loading' | 'ready' | 'failed';
  traceListCount: number;
  traceStatus:
    | 'idle'
    | 'loading'
    | 'ready'
    | 'partial'
    | 'failed'
    | 'empty';
  trace: TraceView | null;
  isExampleRoute: boolean;
}

export function derivePageState(input: PageStateInput): PageState {
  if (input.isExampleRoute) {
    if (input.traceStatus === 'failed') {
      return 'failed';
    }
    if (input.traceStatus === 'partial' && input.trace) {
      return 'partial';
    }
    if (input.traceStatus === 'ready' && input.trace) {
      return 'ready';
    }
    return 'loading';
  }
  if (
    input.catalogStatus === 'idle' ||
    input.catalogStatus === 'loading'
  ) {
    return 'loading';
  }
  if (input.catalogStatus === 'failed') {
    return 'failed';
  }
  if (input.sessionCount === 0) {
    return 'empty';
  }
  if (input.traceStatus === 'failed') {
    return 'failed';
  }
  if (input.traceStatus === 'partial' && input.trace) {
    return 'partial';
  }
  if (input.traceStatus === 'ready' && input.trace) {
    return 'ready';
  }
  if (input.traceListStatus === 'failed') {
    return 'failed';
  }
  if (
    input.traceListStatus === 'idle' ||
    input.traceListStatus === 'loading' ||
    input.traceStatus === 'idle' ||
    input.traceStatus === 'loading'
  ) {
    return 'loading';
  }
  if (input.traceListCount === 0) {
    return 'empty';
  }
  return input.trace ? 'ready' : 'empty';
}
