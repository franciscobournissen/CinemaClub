import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';
import { CompactViewport } from '../../shared/viewport/compact-viewport';

const URL1 = 'https://image.tmdb.org/t/p/w342/a.jpg';
const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Aventura'], classification: 'ATP', posterUrl: null as string | null };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genres: ['Terror'], classification: '+18', posterUrl: URL1 };

function setupCmp() {
  const r = setup({}, true);
  return { ...r, cmp: r.fixture.componentInstance };
}

function setup(overrides: Record<string, unknown> = {}, compact = false) {
  const svc = {
    getMovies: vi.fn(() => of([dune, alien])),
    refreshPoster: vi.fn(),
    backfillPosters: vi.fn(),
    getImpact: vi.fn(() => of({ functions: 0, upcomingFunctions: 0, ticketsSold: 0, upcomingTicketsSold: 0 })),
    ...overrides
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: MovieService, useValue: svc },
      ...(compact ? [{ provide: CompactViewport, useValue: { compact: () => true } }] : [])
    ]
  });
  const fixture = TestBed.createComponent(AdminPeliculasComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const rowBtn = (i: number) => el.querySelectorAll('.movie-row')[i].querySelector('button.btn-poster') as HTMLButtonElement;
  const backfillBtn = () => el.querySelector('button.btn-backfill') as HTMLButtonElement;
  const msg = () => el.querySelector('.alert')?.textContent?.trim();
  return { fixture, el, svc, rowBtn, backfillBtn, msg };
}

describe('AdminPeliculasComponent posters', () => {
  it('has a first column with an sm thumbnail inside .table-scroll', () => {
    const { el } = setup();
    expect(el.querySelector('.table-scroll table.movies-table')).not.toBeNull();
    const rows = el.querySelectorAll('.movie-row');
    expect(rows[0].querySelector('td:first-child .poster-sm svg[role="img"]')).not.toBeNull();
    expect(rows[1].querySelector('td:first-child .poster-sm img')!.getAttribute('src')).toBe(URL1);
    expect(el.querySelector('thead th:first-child')!.textContent!.trim()).toBe('Poster');
  });

  it('empty state spans every column', () => {
    const { el } = setup({ getMovies: () => of([]) });
    expect(el.querySelector('td.empty-state')!.getAttribute('colspan')).toBe('6');
  });

  it('renders the buttons with their text and classes', () => {
    const { rowBtn, backfillBtn } = setup();
    expect(rowBtn(0).className).toContain('btn btn-secondary btn-poster');
    expect(rowBtn(0).textContent!.trim()).toBe('Buscar poster');
    expect(backfillBtn().className).toContain('btn btn-secondary btn-backfill');
    expect(backfillBtn().textContent!.trim()).toBe('Completar posters faltantes');
  });

  it('updates the row in place when a poster is found', () => {
    const refreshPoster = vi.fn(() => of({ ...dune, posterUrl: URL1 }));
    const { fixture, el, rowBtn, msg } = setup({ refreshPoster });
    rowBtn(0).click();
    fixture.detectChanges();
    expect(refreshPoster).toHaveBeenCalledWith(1);
    expect(msg()).toBe('Poster encontrado para «Dune».');
    expect(el.querySelectorAll('.movie-row')).toHaveLength(2);
    expect(el.querySelectorAll('.movie-row')[0].querySelector('.poster-sm img')!.getAttribute('src')).toBe(URL1);
  });

  it('reports when nothing was found and keeps the placeholder', () => {
    const { fixture, el, rowBtn, msg } = setup({ refreshPoster: () => of({ ...dune }) });
    rowBtn(0).click();
    fixture.detectChanges();
    expect(msg()).toBe('No encontramos un poster para «Dune». Revisá el título o probá más tarde.');
    expect(el.querySelectorAll('.movie-row')[0].querySelector('svg[role="img"]')).not.toBeNull();
  });

  it('shows the server text on 409', () => {
    const text = 'El servicio de posters no está configurado: falta la clave de TMDB.';
    const err = new HttpErrorResponse({ status: 409, error: { error: text, status: 409, timestamp: 't' } });
    const { fixture, rowBtn, msg } = setup({ refreshPoster: () => throwError(() => err) });
    rowBtn(0).click();
    fixture.detectChanges();
    expect(msg()).toBe(text);
  });

  it('falls back to a generic message on other errors', () => {
    const { fixture, rowBtn, msg } = setup({ refreshPoster: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    rowBtn(1).click();
    fixture.detectChanges();
    expect(msg()).toBe('No pudimos buscar el poster. Intentá de nuevo.');
  });

  it('disables the buttons while a poster search is running', () => {
    const s = new Subject<typeof dune>();
    const { fixture, rowBtn, backfillBtn, svc } = setup({ refreshPoster: vi.fn(() => s) });
    rowBtn(0).click();
    fixture.detectChanges();
    expect(rowBtn(0).disabled).toBe(true);
    expect(backfillBtn().disabled).toBe(true);
    rowBtn(0).click();
    expect(svc.refreshPoster).toHaveBeenCalledTimes(1);
    s.next({ ...dune, posterUrl: URL1 });
    s.complete();
    fixture.detectChanges();
    expect(rowBtn(0).disabled).toBe(false);
    expect(backfillBtn().disabled).toBe(false);
  });

  it('backfill shows the counts', () => {
    const { fixture, backfillBtn, msg } = setup({ backfillPosters: () => of({ processed: 5, found: 3, notFound: 2 }) });
    backfillBtn().click();
    fixture.detectChanges();
    expect(msg()).toBe('Posters completados: 3 de 5. Sin poster: 2.');
  });

  it('backfill reloads the list so rows show the new posters', () => {
    const getMovies = vi.fn()
      .mockReturnValueOnce(of([dune, alien]))
      .mockReturnValue(of([{ ...dune, posterUrl: URL1 }, alien]));
    const { fixture, el, backfillBtn } = setup({ getMovies, backfillPosters: () => of({ processed: 1, found: 1, notFound: 0 }) });
    backfillBtn().click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.movie-row')[0].querySelector('.poster-sm img')).not.toBeNull();
  });

  it('backfill shows the server text on 409 and a fallback otherwise, and is disabled while running', () => {
    const text = 'El servicio de posters no está configurado: falta la clave de TMDB.';
    const s = new Subject<{ processed: number; found: number; notFound: number }>();
    const a = setup({ backfillPosters: vi.fn(() => s) });
    a.backfillBtn().click();
    a.fixture.detectChanges();
    expect(a.backfillBtn().disabled).toBe(true);
    expect(a.rowBtn(0).disabled).toBe(true);
    s.error(new HttpErrorResponse({ status: 409, error: { error: text } }));
    a.fixture.detectChanges();
    expect(a.msg()).toBe(text);
    expect(a.backfillBtn().disabled).toBe(false);

    TestBed.resetTestingModule();
    const b = setup({ backfillPosters: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    b.backfillBtn().click();
    b.fixture.detectChanges();
    expect(b.msg()).toBe('No pudimos completar los posters. Intentá de nuevo.');
  });

  it('backfill says everything is complete when there was nothing to do', () => {
    const { fixture, el, backfillBtn, msg } = setup({ backfillPosters: () => of({ processed: 0, found: 0, notFound: 0 }) });
    backfillBtn().click();
    fixture.detectChanges();
    expect(msg()).toBe('Todas las películas ya tienen poster.');
    expect(el.querySelector('.alert')!.classList.contains('alert-success')).toBe(true);
  });

  it('marks only genre, duration and rating columns as secondary', () => {
    const { el } = setup();
    const secondary = (cells: Element[]) => cells.map(c => c.classList.contains('col-secondary'));
    expect(secondary(Array.from(el.querySelectorAll('thead th')))).toEqual([false, false, true, true, true, false]);
    for (const row of Array.from(el.querySelectorAll('.movie-row'))) {
      expect(secondary(Array.from(row.querySelectorAll('td')))).toEqual([false, false, true, true, true, false]);
    }
  });

  it('desktop keeps the three buttons and no row menu', () => {
    const { el } = setup();
    for (const row of Array.from(el.querySelectorAll('.movie-row'))) {
      expect(row.querySelector('.btn-poster')).not.toBeNull();
      expect(row.querySelector('.btn-edit')).not.toBeNull();
      expect(row.querySelector('.btn-delete')).not.toBeNull();
    }
    expect(el.querySelector('app-row-actions')).toBeNull();
  });

  describe('compact viewport', () => {
    const items = (el: HTMLElement, i: number) =>
      Array.from(el.querySelectorAll('.movie-row')[i].querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    const item = (el: HTMLElement, i: number, text: string) => items(el, i).find(b => b.textContent!.trim() === text)!;

    it('renders a row menu instead of the buttons', () => {
      const { el } = setup({}, true);
      for (let i = 0; i < 2; i++) {
        const row = el.querySelectorAll('.movie-row')[i];
        expect(row.querySelector('app-row-actions')).not.toBeNull();
        expect(row.querySelector('.btn-poster, .btn-edit, .btn-delete')).toBeNull();
        expect(items(el, i).map(b => b.textContent!.trim())).toEqual(['Buscar poster', 'Editar', 'Eliminar']);
      }
      expect(el.querySelector('.movie-row .row-actions-trigger')!.getAttribute('aria-label')).toBe('Acciones de Dune');
    });

    it('Buscar poster refreshes the poster', () => {
      const refreshPoster = vi.fn(() => of({ ...dune, posterUrl: URL1 }));
      const { fixture, el, svc } = setup({ refreshPoster }, true);
      item(el, 0, 'Buscar poster').click();
      fixture.detectChanges();
      expect(svc.refreshPoster).toHaveBeenCalledWith(1);
    });

    it('Editar opens the form with that movie', () => {
      const { fixture, el, cmp } = setupCmp();
      item(el, 1, 'Editar').click();
      fixture.detectChanges();
      expect(cmp.editingId()).toBe(2);
      expect((el.querySelector('#movie-title') as HTMLInputElement).value).toBe('Alien');
    });

    it('Eliminar opens the delete confirmation', () => {
      const { fixture, el, cmp, svc } = setupCmp();
      item(el, 0, 'Eliminar').click();
      fixture.detectChanges();
      expect(cmp.deleteTarget()!.id).toBe(1);
      expect(svc.getImpact).toHaveBeenCalledWith(1);
      expect(el.querySelector('.delete-item')!.textContent).toContain('Dune');
    });

    it('disables items like the desktop buttons', () => {
      const s = new Subject<typeof dune>();
      const { fixture, el } = setup({ refreshPoster: vi.fn(() => s) }, true);
      const cmp = fixture.componentInstance;
      expect(items(el, 0).map(b => b.disabled)).toEqual([false, false, false]);
      item(el, 0, 'Buscar poster').click();
      fixture.detectChanges();
      expect(items(el, 0).map(b => b.disabled)).toEqual([true, false, false]);
      s.next({ ...dune, posterUrl: URL1 });
      s.complete();
      cmp.saving.set(true);
      fixture.detectChanges();
      expect(items(el, 0).map(b => b.disabled)).toEqual([false, true, true]);
    });
  });
});
