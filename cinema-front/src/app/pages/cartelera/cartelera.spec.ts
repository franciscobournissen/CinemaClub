import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { CarteleraComponent } from './cartelera';
import { MovieService } from '../../services/movie.service';
import { Movie } from '../../models/movie.model';

const dune = { id: 1, title: 'Dune', genres: ['Aventura', 'Ciencia ficción'], lengthMin: 155, classification: 'ATP', posterUrl: null } as unknown as Movie;
const alien = { id: 2, title: 'Alien', genres: ['Terror'], lengthMin: 117, classification: '+18', posterUrl: null } as unknown as Movie;

function setup(getMovies: () => unknown) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: MovieService, useValue: { getMovies } }]
  });
  const fixture = TestBed.createComponent(CarteleraComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('CarteleraComponent', () => {
  it('renders one card per movie, each a link to its detail page', () => {
    const { el } = setup(() => of([dune, alien]));
    const cards = Array.from(el.querySelectorAll('a.movie-card'));
    expect(cards.map(c => c.getAttribute('href'))).toEqual(['/peliculas/1', '/peliculas/2']);
    expect(cards[0].querySelector('.movie-title')!.textContent!.trim()).toBe('Dune');
  });

  it('shows genres and duration in the meta line and the classification as a badge', () => {
    const { el } = setup(() => of([dune]));
    const meta = el.querySelector('.movie-meta')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(meta).toBe('Aventura · Ciencia ficción · 2 h 35 min');
    expect(el.querySelector('.badge')!.textContent!.trim()).toBe('ATP');
  });

  it('keeps the meta line free of empty separators when the movie has no genres or length', () => {
    const bare = { id: 3, title: 'Sin datos', genres: [], lengthMin: 0, classification: '' } as unknown as Movie;
    const { el } = setup(() => of([bare]));
    expect(el.querySelector('.movie-meta')).toBeNull();
    expect(el.querySelector('.badge')).toBeNull();
  });

  it('no longer offers a functions panel or a "Ver funciones" button', () => {
    const { el } = setup(() => of([dune]));
    expect(el.querySelector('.functions-panel')).toBeNull();
    expect(el.textContent).not.toContain('Ver funciones');
    expect(el.querySelector('button')).toBeNull();
  });

  it('while loading, reserves space with skeleton cards and does not claim the cartelera is empty', () => {
    const pending = new Subject<Movie[]>();
    const { el } = setup(() => pending);
    expect(el.querySelectorAll('.movie-card.skeleton').length).toBeGreaterThan(0);
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Cargando cartelera');
    expect(el.textContent).not.toContain('Todavía no hay películas');
  });

  it('shows the empty message only when the load succeeded with no movies', () => {
    const { el } = setup(() => of([]));
    expect(el.textContent).toContain('Todavía no hay películas en cartelera');
    expect(el.querySelectorAll('.movie-card').length).toBe(0);
  });

  it('shows an error with a retry that reloads the movies', () => {
    let calls = 0;
    const { fixture, el } = setup(() => (++calls === 1 ? throwError(() => new Error('boom')) : of([dune])));
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('No pudimos cargar la cartelera');
    expect(el.textContent).not.toContain('Todavía no hay películas');
    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(calls).toBe(2);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelectorAll('a.movie-card').length).toBe(1);
  });

  it('ignores a late response of a previous attempt after a retry', () => {
    const first = new Subject<Movie[]>();
    const second = new Subject<Movie[]>();
    let calls = 0;
    const { fixture, el } = setup(() => (++calls === 1 ? first : second));
    fixture.componentInstance.reload();
    second.next([alien]);
    first.next([dune]);
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('.movie-title')).map(t => t.textContent!.trim())).toEqual(['Alien']);
  });
});
