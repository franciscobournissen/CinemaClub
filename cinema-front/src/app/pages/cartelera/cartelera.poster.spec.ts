import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CarteleraComponent } from './cartelera';
import { MovieService } from '../../services/movie.service';

const URL1 = 'https://image.tmdb.org/t/p/w342/a.jpg';
const withPoster = { id: 1, title: 'Dune', genres: ['Aventura'], lengthMin: 155, classification: 'ATP', posterUrl: URL1 };
const noPoster = { id: 2, title: 'Alien', genres: ['Terror'], lengthMin: 117, classification: '+18', posterUrl: null };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: MovieService, useValue: { getMovies: () => of([withPoster, noPoster]) } }]
  });
  const fixture = TestBed.createComponent(CarteleraComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('CarteleraComponent posters', () => {
  it('shows a full-width poster in each card, image or placeholder', () => {
    const el = setup();
    const cards = el.querySelectorAll('.movie-card');
    expect(cards[0].querySelector('app-poster img')!.getAttribute('src')).toBe(URL1);
    expect(cards[0].querySelector('.poster-fill')).not.toBeNull();
    expect(cards[1].querySelector('app-poster svg[role="img"]')!.getAttribute('aria-label')).toBe('Sin poster disponible para Alien');
  });

  it('hides the poster from assistive tech so the link is announced once, by the title', () => {
    const el = setup();
    el.querySelectorAll('.movie-card').forEach(c => expect(c.querySelector('.movie-poster')!.getAttribute('aria-hidden')).toBe('true'));
  });
});
