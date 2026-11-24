import { performance } from 'node:perf_hooks';

export interface Clock {
  wallNow(): number;
  monotonicNow(): number;
}

export const systemClock: Clock = {
  wallNow: () => Date.now(),
  monotonicNow: () => performance.now()
};
