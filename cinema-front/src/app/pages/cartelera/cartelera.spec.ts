import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CarteleraComponent } from './cartelera';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { NOW } from '../../utils/function-time';

const room = { id: 1, name: 'A', totalRows: 3, totalCols: 3 };
const movie = { id: 1, title: 'Dune' } as never;
const other = { id: 2, title: 'Otra' } as never;
const fn = (id: number, m: unknown, startTime: string) => ({ id, room, movie: m, startTime, price: 3500 });

function setup(functions: unknown[]) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => new Date('2030-01-01T10:00:00') },
      { provide: MovieService, useValue: { getMovies: () => of([movie, other]) } },
      { provide: FunctionService, useValue: { getAllFunctions: () => of(functions) } }
    ]
  });
  const fixture = TestBed.createComponent(CarteleraComponent);
  fixture.detectChanges();
  return { fixture, cmp: fixture.componentInstance };
}

describe('CarteleraComponent', () => {
  it('shows only upcoming functions of the movie', () => {
    const { cmp } = setup([
      fn(1, movie, '2029-12-31T20:00:00'),
      fn(2, movie, '2030-01-01T10:00:00'),
      fn(3, movie, '2030-01-01T10:00:01'),
      fn(4, other, '2030-01-02T10:00:00')
    ]);
    cmp.loadFunctionsForMovie(movie);
    expect(cmp.movieFunctions().map(f => f.id)).toEqual([3]);
  });

  it('shows the empty message when none is upcoming', () => {
    const { cmp, fixture } = setup([fn(1, movie, '2029-12-31T20:00:00')]);
    cmp.loadFunctionsForMovie(movie);
    fixture.detectChanges();
    expect(cmp.movieFunctions()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No hay funciones próximas para esta película todavía.');
  });

  it('renders the price with the es-AR format', () => {
    const { cmp, fixture } = setup([fn(3, movie, '2030-01-01T10:00:01')]);
    cmp.loadFunctionsForMovie(movie);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.function-price').textContent.trim()).toBe('$3.500');
  });

  it('renders every genre of a movie in its card', () => {
    const multi = { id: 9, title: 'Avengers', genres: ['Acción', 'Ciencia ficción'], lengthMin: 176, classification: '+13' } as never;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: NOW, useValue: () => new Date('2030-01-01T10:00:00') },
        { provide: MovieService, useValue: { getMovies: () => of([multi]) } },
        { provide: FunctionService, useValue: { getAllFunctions: () => of([]) } }
      ]
    });
    const fixture = TestBed.createComponent(CarteleraComponent);
    fixture.detectChanges();
    const meta = fixture.nativeElement.querySelector('.movie-meta').textContent.replace(/\s+/g, ' ').trim();
    expect(meta).toBe('Acción · Ciencia ficción · 176 min · +13');
  });
});
