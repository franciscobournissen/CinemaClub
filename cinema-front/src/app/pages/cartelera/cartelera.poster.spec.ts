import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CarteleraComponent } from './cartelera';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { NOW } from '../../utils/function-time';

const URL1 = 'https://image.tmdb.org/t/p/w342/a.jpg';
const withPoster = { id: 1, title: 'Dune', genres: ['Aventura'], lengthMin: 155, classification: 'ATP', posterUrl: URL1 };
const noPoster = { id: 2, title: 'Alien', genres: ['Terror'], lengthMin: 117, classification: '+18', posterUrl: null };

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => new Date('2030-01-01T10:00:00') },
      { provide: MovieService, useValue: { getMovies: () => of([withPoster, noPoster]) } },
      { provide: FunctionService, useValue: { getAllFunctions: () => of([]) } }
    ]
  });
  const fixture = TestBed.createComponent(CarteleraComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance };
}

describe('CarteleraComponent posters', () => {
  it('shows an md poster in each card, image or placeholder', () => {
    const { el } = setup();
    const cards = el.querySelectorAll('.movie-card');
    expect(cards[0].querySelector('app-poster img')!.getAttribute('src')).toBe(URL1);
    expect(cards[0].querySelector('.poster-md')).not.toBeNull();
    expect(cards[1].querySelector('app-poster svg[role="img"]')!.getAttribute('aria-label')).toBe('Sin poster disponible para Alien');
  });

  it('keeps the «Ver funciones» button inside every card', () => {
    const { el } = setup();
    el.querySelectorAll('.movie-card').forEach(c => expect(c.querySelector('button.btn-primary')!.textContent).toContain('Ver funciones'));
  });

  it('shows an lg poster in the functions panel once a movie is selected', () => {
    const { el, fixture, cmp } = setup();
    expect(el.querySelector('.functions-panel')).toBeNull();
    cmp.loadFunctionsForMovie(withPoster as never);
    fixture.detectChanges();
    const panel = el.querySelector('.functions-panel')!;
    expect(panel.querySelector('.poster-lg img')!.getAttribute('src')).toBe(URL1);
    expect(panel.textContent).toContain('Funciones — Dune');
  });

  it('shows the placeholder in the functions panel when the selected movie has no poster', () => {
    const { el, fixture, cmp } = setup();
    cmp.loadFunctionsForMovie(noPoster as never);
    fixture.detectChanges();
    expect(el.querySelector('.functions-panel .poster-lg svg[role="img"]')).not.toBeNull();
  });
});
