import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { PeliculaComponent } from './pelicula';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { NOW } from '../../utils/function-time';

// Local-time dates (no zone) so the tests do not depend on the machine time zone.
const NOW_DATE = new Date('2026-12-19T12:00:00');

const movie = {
  id: 7, title: 'Dune', description: 'Línea uno\nLínea dos', lengthMin: 148,
  genres: ['Ciencia ficción', 'Aventura'], classification: '+13', posterUrl: null
};
const room = { id: 1, name: '2', totalRows: 3, totalCols: 3, disabledSeats: [] };
const fn = (id: number, startTime: string, m: { id: number } = movie, price = 3500) =>
  ({ id, movie: m, room, startTime, price });

interface Opts {
  url?: string;
  movie$?: unknown;
  functions$?: unknown;
  getAllFunctions?: () => unknown;
}

async function setup(opts: Opts = {}) {
  const getMovie = vi.fn(() => (opts.movie$ ?? of(movie)) as never);
  const getAllFunctions = vi.fn(opts.getAllFunctions ?? (() => (opts.functions$ ?? of([])) as never));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'peliculas/:id', component: PeliculaComponent }]),
      { provide: NOW, useValue: () => NOW_DATE },
      { provide: MovieService, useValue: { getMovie } },
      { provide: FunctionService, useValue: { getAllFunctions } }
    ]
  });
  const harness = await RouterTestingHarness.create();
  const cmp = await harness.navigateByUrl(opts.url ?? '/peliculas/7', PeliculaComponent);
  harness.detectChanges();
  const el = harness.routeNativeElement as HTMLElement;
  return { harness, cmp, el, getMovie, getAllFunctions };
}

const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function expectNotFound(el: HTMLElement) {
  expect(el.querySelectorAll('h1').length).toBe(1);
  expect(text(el.querySelector('h1'))).toBe('No encontramos esa película');
  const link = el.querySelector('a.btn')!;
  expect(text(link)).toBe('Volver a la cartelera');
  expect(link.getAttribute('href')).toBe('/');
  expect(el.querySelector('.hero')).toBeNull();
}

describe('PeliculaComponent', () => {
  it('shows a status while loading and reserves the hero', async () => {
    const { el } = await setup({ movie$: new Subject() });
    const status = el.querySelector('[role="status"]')!;
    expect(text(status)).toBe('Cargando película…');
    expect(el.querySelector('.hero-skeleton')).not.toBeNull();
    expect(el.querySelector('h1')).toBeNull();
  });

  it('renders the movie: title, genres, duration, badge and description', async () => {
    const { el, getMovie } = await setup();
    expect(getMovie).toHaveBeenCalledWith(7);
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(text(el.querySelector('h1'))).toBe('Dune');
    expect(text(el.querySelector('.meta'))).toContain('Ciencia ficción · Aventura');
    expect(text(el.querySelector('.meta'))).toContain('2 h 28 min');
    expect(text(el.querySelector('.badge'))).toBe('+13');
    expect(text(el.querySelector('.description'))).toBe('Línea uno Línea dos');
    expect(el.querySelector('app-poster .poster-xl')).not.toBeNull();
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('omits the description block when there is none', async () => {
    const { el } = await setup({ movie$: of({ ...movie, description: '' }) });
    expect(el.querySelector('.description')).toBeNull();
  });

  it('omits the description block when it is missing', async () => {
    const { el } = await setup({ movie$: of({ ...movie, description: undefined }) });
    expect(el.querySelector('.description')).toBeNull();
  });

  it('has a back link to the cartelera', async () => {
    const { el } = await setup();
    const back = el.querySelector('a.back-link')!;
    expect(text(back)).toBe('← Cartelera');
    expect(back.getAttribute('href')).toBe('/');
  });

  it('groups upcoming functions by day with Hoy / Mañana / weekday labels, sorted', async () => {
    const { el } = await setup({
      functions$: of([
        fn(5, '2026-12-26T21:00:00'),
        fn(3, '2026-12-20T18:00:00'),
        fn(2, '2026-12-19T22:00:00'),
        fn(1, '2026-12-19T15:00:00'),
        fn(4, '2026-12-20T10:00:00')
      ])
    });
    expect(text(el.querySelector('h2'))).toBe('Funciones');
    const days = Array.from(el.querySelectorAll('h3')).map(h => text(h));
    expect(days).toEqual(['Hoy', 'Mañana', 'Sábado 26 de diciembre']);
    const hrefs = Array.from(el.querySelectorAll('ul.function-list a')).map(a => a.getAttribute('href'));
    expect(hrefs).toEqual([
      '/tickets?functionId=1', '/tickets?functionId=2',
      '/tickets?functionId=4', '/tickets?functionId=3',
      '/tickets?functionId=5'
    ]);
    const section = el.querySelector('section.day')!;
    const h3 = section.querySelector('h3')!;
    expect(h3.id).toBeTruthy();
    expect(section.getAttribute('aria-labelledby')).toBe(h3.id);
  });

  it('renders each chip with time, room, price and an accessible name', async () => {
    const { el } = await setup({
      functions$: of([fn(1, '2026-12-19T21:00:00'), fn(2, '2026-12-20T09:30:00', movie, 4200), fn(3, '2026-12-26T21:00:00')])
    });
    const chips = Array.from(el.querySelectorAll('a.function-chip'));
    expect(chips.length).toBe(3);
    expect(text(chips[0].querySelector('.chip-time'))).toBe('21:00');
    expect(text(chips[0].querySelector('.chip-room'))).toBe('Sala 2');
    expect(text(chips[0].querySelector('.chip-price'))).toBe('$3.500');
    expect(chips[0].getAttribute('aria-label')).toBe('Función de hoy a las 21:00 en Sala 2, $3.500. Comprar entradas.');
    expect(chips[1].getAttribute('aria-label')).toBe('Función de mañana a las 09:30 en Sala 2, $4.200. Comprar entradas.');
    expect(chips[2].getAttribute('aria-label')).toBe('Función del sábado 26 de diciembre a las 21:00 en Sala 2, $3.500. Comprar entradas.');
  });

  it('excludes past functions, the current instant and other movies', async () => {
    const { el } = await setup({
      functions$: of([
        fn(1, '2026-12-19T11:59:00'),
        fn(2, '2026-12-19T12:00:00'),
        fn(3, '2026-12-19T12:01:00'),
        fn(4, '2026-12-20T12:00:00', { id: 8 })
      ])
    });
    const hrefs = Array.from(el.querySelectorAll('a.function-chip')).map(a => a.getAttribute('href'));
    expect(hrefs).toEqual(['/tickets?functionId=3']);
  });

  it('tells the user to pick a function only when there are functions to pick', async () => {
    const withFns = await setup({ functions$: of([fn(1, '2026-12-19T21:00:00')]) });
    expect(text(withFns.el.querySelector('.section-hint'))).toBe('Elegí una función para comprar tus entradas.');
  });

  it('does not show the pick-a-function hint while loading, on error or with no functions', async () => {
    const loading = await setup({ functions$: new Subject() });
    expect(loading.el.querySelector('.section-hint')).toBeNull();
    TestBed.resetTestingModule();
    const failed = await setup({ functions$: throwError(() => new Error('boom')) });
    expect(failed.el.querySelector('.section-hint')).toBeNull();
    TestBed.resetTestingModule();
    const empty = await setup({ functions$: of([fn(1, '2026-12-01T10:00:00')]) });
    expect(empty.el.querySelector('.section-hint')).toBeNull();
  });

  it('shows the empty state with a link to other movies', async () => {
    const { el } = await setup({ functions$: of([fn(1, '2026-12-01T10:00:00')]) });
    const card = el.querySelector('.card.empty-functions')!;
    expect(text(card)).toContain('Todavía no hay funciones programadas para esta película.');
    const link = card.querySelector('a')!;
    expect(text(link)).toBe('Ver otras películas');
    expect(link.getAttribute('href')).toBe('/');
    expect(el.querySelector('a.function-chip')).toBeNull();
  });

  it('shows an error with retry when functions fail, and reloads them', async () => {
    const getAll = vi.fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValueOnce(of([fn(1, '2026-12-20T20:00:00')]));
    const { el, harness, getAllFunctions } = await setup({ getAllFunctions: getAll });
    const alert = el.querySelector('.alert.alert-error')!;
    expect(text(alert)).toContain('No pudimos cargar las funciones. Intentá de nuevo.');
    expect(el.querySelector('.empty-functions')).toBeNull();
    const retry = Array.from(alert.querySelectorAll('button')).find(b => text(b) === 'Reintentar')!;
    expect(retry).toBeDefined();
    retry.click();
    harness.detectChanges();
    expect(getAllFunctions).toHaveBeenCalledTimes(2);
    expect(el.querySelector('.alert-error')).toBeNull();
    expect(el.querySelectorAll('a.function-chip').length).toBe(1);
  });

  it.each([['abc'], ['0'], ['-3'], ['1.5'], ['7x']])('shows not found for the invalid id %j without calling the API', async id => {
    const { el, getMovie } = await setup({ url: `/peliculas/${id}` });
    expect(getMovie).not.toHaveBeenCalled();
    expectNotFound(el);
  });

  it('shows not found when the movie returns 404', async () => {
    const { el } = await setup({ movie$: throwError(() => new HttpErrorResponse({ status: 404 })) });
    expectNotFound(el);
  });

  it('shows not found when loading the movie fails for another reason', async () => {
    const { el } = await setup({ movie$: throwError(() => new HttpErrorResponse({ status: 500 })) });
    expectNotFound(el);
  });

  it('sets the tab title and restores the previous one on destroy', async () => {
    document.title = 'Antes';
    await setup();
    const title = TestBed.inject(Title);
    expect(title.getTitle()).toBe('Dune · Cine Astral');
    TestBed.resetTestingModule();
    expect(title.getTitle()).toBe('Antes');
  });
});
