import { InjectionToken } from '@angular/core';

/** Wall clock in epoch milliseconds; tests replace it to make elapsed times deterministic. */
export const CLOCK = new InjectionToken<() => number>('CLOCK', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});
