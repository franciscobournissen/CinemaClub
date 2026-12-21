import { TestBed } from '@angular/core/testing';

import { COMPACT_QUERY, CompactViewport } from './compact-viewport';

function stubMatchMedia(matches: boolean) {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const mql = {
    matches,
    addEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.delete(l)
  };
  const fn = vi.fn(() => mql);
  vi.stubGlobal('matchMedia', fn);
  return { fn, listeners, fire: (m: boolean) => listeners.forEach(l => l({ matches: m } as MediaQueryListEvent)) };
}

describe('CompactViewport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is not compact when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(TestBed.inject(CompactViewport).compact()).toBe(false);
  });

  it('reads the initial match and follows changes', () => {
    const m = stubMatchMedia(true);
    const vp = TestBed.inject(CompactViewport);
    expect(m.fn).toHaveBeenCalledWith(COMPACT_QUERY);
    expect(vp.compact()).toBe(true);
    m.fire(false);
    expect(vp.compact()).toBe(false);
  });

  it('stops listening when destroyed', () => {
    const m = stubMatchMedia(false);
    TestBed.inject(CompactViewport);
    expect(m.listeners.size).toBe(1);
    TestBed.resetTestingModule();
    expect(m.listeners.size).toBe(0);
  });
});
