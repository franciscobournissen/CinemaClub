import { InjectionToken } from '@angular/core';

/** Una función es reservable solo si empieza estrictamente en el futuro. */
export function isUpcoming(startTime: string, now: Date = new Date()): boolean {
  return new Date(startTime).getTime() > now.getTime();
}

/** Reloj inyectable (permite fijar "ahora" en los tests). */
export const NOW = new InjectionToken<() => Date>('NOW', {
  providedIn: 'root',
  factory: () => () => new Date()
});
