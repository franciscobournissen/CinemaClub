import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CarteleraComponent } from './cartelera';
import { MovieService } from '../../services/movie.service';
import { Movie } from '../../models/movie.model';

const mk = (id: number, title: string) => ({ id, title, genres: [], lengthMin: 0, classification: '', posterUrl: null }) as unknown as Movie;
const movies = [mk(1, 'El Padrino'), mk(2, 'Padrino 2'), mk(3, 'Amélie'), mk(4, 'Alien')];

function setup(getMovies: () => unknown = () => of(movies), q: string | null = null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MovieService, useValue: { getMovies } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(q === null ? {} : { q }) } } }
    ]
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(CarteleraComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (text: string) => {
    const input = el.querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const titles = () => Array.from(el.querySelectorAll('.movie-title')).map(t => t.textContent!.trim());
  return { fixture, el, type, titles, navigate };
}

describe('CarteleraComponent search', () => {
  afterEach(() => vi.useRealTimers());

  it('filters by partial, accent- and case-insensitive text, ranked', () => {
    const { type, titles } = setup();
    type('PADRI');
    expect(titles()).toEqual(['Padrino 2', 'El Padrino']);
    type('amelie');
    expect(titles()).toEqual(['Amélie']);
  });

  it('announces the result count in the search box status', () => {
    const { el, type } = setup();
    type('padrino');
    expect(el.querySelector('.search-status')!.textContent).toContain('2 resultados');
  });

  it('does not render the search box while loading, on error or with an empty catalog', () => {
    expect(setup(() => new Subject<Movie[]>()).el.querySelector('app-search-box')).toBeNull();
    TestBed.resetTestingModule();
    expect(setup(() => throwError(() => new Error('x'))).el.querySelector('app-search-box')).toBeNull();
    TestBed.resetTestingModule();
    expect(setup(() => of([])).el.querySelector('app-search-box')).toBeNull();
  });

  it('shows a no-results message and a button that restores the full grid', () => {
    const { fixture, el, type, titles } = setup();
    type('  zzz ');
    expect(el.querySelector('.empty-state')!.textContent!.trim()).toBe('No encontramos películas que coincidan con «zzz».');
    expect(el.querySelectorAll('.movie-card').length).toBe(0);
    const btn = el.querySelector('button.btn.btn-secondary') as HTMLButtonElement;
    expect(btn.textContent!.trim()).toBe('Limpiar búsqueda');
    btn.click();
    fixture.detectChanges();
    expect(titles().length).toBe(4);
    expect(el.querySelector('.empty-state')).toBeNull();
  });

  it('keeps the original empty message for an empty catalog', () => {
    const { el } = setup(() => of([]));
    expect(el.querySelector('.empty-state')!.textContent).toContain('Todavía no hay películas en cartelera.');
    expect(el.querySelector('button')).toBeNull();
  });

  it('filters on load from the q query param', () => {
    const { titles, el } = setup(undefined, ' alien ');
    expect(titles()).toEqual(['Alien']);
    expect(el.querySelector('input')!.value).toBe('alien');
  });

  it('caps an absurdly long q at 100 characters', () => {
    const { el } = setup(undefined, 'a'.repeat(300));
    expect(el.querySelector('input')!.value.length).toBe(100);
  });

  it('does not navigate on init when the URL already matches', () => {
    vi.useFakeTimers();
    const { fixture, navigate } = setup(undefined, 'alien');
    fixture.detectChanges();
    vi.advanceTimersByTime(1000);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('writes q to the URL after the debounce, and clearing removes it', () => {
    vi.useFakeTimers();
    const { fixture, type, navigate } = setup();
    type('a');
    type(' ali ');
    vi.advanceTimersByTime(299);
    expect(navigate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][1]).toMatchObject({ queryParams: { q: 'ali' }, queryParamsHandling: 'merge', replaceUrl: true });

    type('');
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(navigate.mock.calls[1][1]).toMatchObject({ queryParams: { q: null } });
  });

  it('filters instantly, before the URL debounce fires', () => {
    vi.useFakeTimers();
    const { type, titles } = setup();
    type('alien');
    expect(titles()).toEqual(['Alien']);
  });

  it('drops the pending URL write when destroyed', () => {
    vi.useFakeTimers();
    const { fixture, type, navigate } = setup();
    type('alien');
    fixture.destroy();
    vi.advanceTimersByTime(1000);
    expect(navigate).not.toHaveBeenCalled();
  });
});
