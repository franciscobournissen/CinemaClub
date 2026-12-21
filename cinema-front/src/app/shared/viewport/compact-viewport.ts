import { Injectable, OnDestroy, signal } from '@angular/core';

/** Phones and small tablets: the admin shows reduced tables and a per-row actions menu. */
export const COMPACT_QUERY = '(max-width: 767px)';

/**
 * Tells whether the viewport is "compact" (phone). Defaults to false when `matchMedia` is not
 * available (tests, server), so the full desktop layout is the baseline.
 */
@Injectable({ providedIn: 'root' })
export class CompactViewport implements OnDestroy {
  private readonly _compact = signal(false);
  readonly compact = this._compact.asReadonly();

  private mql: MediaQueryList | null = null;
  private readonly onChange = (e: MediaQueryListEvent) => this._compact.set(e.matches);

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.mql = window.matchMedia(COMPACT_QUERY);
      this._compact.set(this.mql.matches);
      this.mql.addEventListener('change', this.onChange);
    }
  }

  ngOnDestroy() {
    this.mql?.removeEventListener('change', this.onChange);
  }
}
