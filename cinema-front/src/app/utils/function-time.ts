import { InjectionToken } from '@angular/core';

/** A function is bookable only if it starts strictly in the future. */
export function isUpcoming(startTime: string, now: Date = new Date()): boolean {
  return new Date(startTime).getTime() > now.getTime();
}

/** Injectable clock, so tests can pin "now". */
export const NOW = new InjectionToken<() => Date>('NOW', {
  providedIn: 'root',
  factory: () => () => new Date()
});
