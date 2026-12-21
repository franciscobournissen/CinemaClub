import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';
import { CompactViewport } from '../../shared/viewport/compact-viewport';

const mk = (id: number, title: string) =>
  ({ id, title, lengthMin: 120, genres: ['Drama'], classification: 'ATP', posterUrl: null as string | null });
const MOVIES = [mk(1, 'Alien'), mk(2, 'El Señor de los Anillos'), mk(3, 'Aliens: el regreso'), mk(4, 'Dune')];

function setup(overrides: Record<string, unknown> = {}, compact = false, movies = MOVIES) {
  const svc = {
    getMovies: vi.fn(() => of(movies)),
    refreshPoster: vi.fn((id: number) => of({ ...movies.find(m => m.id === id)!, posterUrl: 'https://x/p.jpg' })),
    backfillPosters: vi.fn(),
    deleteMovie: vi.fn(() => of(void 0)),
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
  const type = (text: string) => {
    const input = el.querySelector('app-search-box input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const titles = () => Array.from(el.querySelectorAll('.movie-row td:nth-child(2)')).map(td => td.textContent!.trim());
  return { fixture, el, svc, type, titles, cmp: fixture.componentInstance };
}

describe('AdminPeliculasComponent search', () => {
  it('renders the search box inside the table card with its label and placeholder', () => {
    const { el } = setup();
    const box = el.querySelector('.card app-search-box')!;
    expect(box).not.toBeNull();
    expect(box.querySelector('label')!.textContent).toContain('Buscar película');
    expect(box.querySelector('input')!.getAttribute('placeholder')).toBe('Buscá una película por título');
    expect(box.compareDocumentPosition(el.querySelector('table.movies-table')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelectorAll('.movie-row')).toHaveLength(4);
  });

  it('does not render the search box when the catalog is empty', () => {
    const { el } = setup({}, false, []);
    expect(el.querySelector('app-search-box')).toBeNull();
    expect(el.querySelector('td.empty-state')!.textContent!.trim()).toBe('Todavía no hay películas.');
  });

  it('filters rows by partial, accent- and case-insensitive match', () => {
    const { type, titles } = setup();
    type('SENOR');
    expect(titles()).toEqual(['El Señor de los Anillos']);
    type('  ali ');
    expect(titles()).toEqual(['Alien', 'Aliens: el regreso']);
  });

  it('ranks title-start matches first', () => {
    const { type, titles } = setup();
    type('el');
    expect(titles()[0]).toBe('El Señor de los Anillos');
    expect(titles()).toContain('Aliens: el regreso');
  });

  it('announces the result count in the search box status', () => {
    const { el, type, fixture } = setup();
    type('alien');
    fixture.detectChanges();
    expect(el.querySelector('app-search-box .search-status')!.textContent!.trim()).toBe('2 resultados');
    type('dune');
    expect(el.querySelector('app-search-box .search-status')!.textContent!.trim()).toBe('1 resultado');
  });

  it('shows one spanning no-match row and the clear button restores all rows', () => {
    const { el, type, titles, fixture } = setup();
    type('  zzz ');
    expect(el.querySelectorAll('.movie-row')).toHaveLength(0);
    const td = el.querySelector('td.empty-state')!;
    expect(td.getAttribute('colspan')).toBe('6');
    expect(td.textContent).toContain('Ninguna película coincide con «zzz».');
    const btn = td.querySelector('button.btn.btn-secondary') as HTMLButtonElement;
    expect(btn.textContent!.trim()).toBe('Limpiar búsqueda');
    btn.click();
    fixture.detectChanges();
    expect(titles()).toHaveLength(4);
    expect(el.querySelector('td.empty-state')).toBeNull();
    expect((el.querySelector('app-search-box input') as HTMLInputElement).value).toBe('');
  });

  describe.each([[false], [true]])('row actions on a filtered list (compact=%s)', (compact) => {
    const act = (el: HTMLElement, fixture: { detectChanges(): void }, label: string) => {
      const row = el.querySelectorAll('.movie-row')[0];
      if (compact) {
        (row.querySelector('.row-actions-trigger') as HTMLButtonElement).click();
        fixture.detectChanges();
        const item = Array.from(row.querySelectorAll('.row-actions-item'))
          .find(b => b.textContent!.trim() === label) as HTMLButtonElement;
        item.click();
      } else {
        const item = Array.from(row.querySelectorAll('td.actions button'))
          .find(b => b.textContent!.trim() === label) as HTMLButtonElement;
        item.click();
      }
      fixture.detectChanges();
    };

    it('Buscar poster acts on the visible movie id', () => {
      const { el, fixture, type, svc } = setup({}, compact);
      type('dune');
      act(el, fixture, 'Buscar poster');
      expect(svc.refreshPoster).toHaveBeenCalledWith(4);
    });

    it('Editar opens the form for the visible movie id', () => {
      const { el, fixture, type, cmp } = setup({}, compact);
      type('dune');
      act(el, fixture, 'Editar');
      expect(cmp.editingId()).toBe(4);
      expect((el.querySelector('#movie-title') as HTMLInputElement).value).toBe('Dune');
    });

    it('Eliminar targets the visible movie id', () => {
      const { el, fixture, type, cmp, svc } = setup({}, compact);
      type('dune');
      act(el, fixture, 'Eliminar');
      expect(cmp.deleteTarget()!.id).toBe(4);
      expect(svc.getImpact).toHaveBeenCalledWith(4);
    });
  });

  it('keeps the query after deleting a movie', () => {
    const { el, fixture, type, titles, cmp, svc } = setup();
    type('alien');
    (el.querySelectorAll('.movie-row')[0].querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('.btn-confirm-yes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(svc.deleteMovie).toHaveBeenCalledWith(1);
    expect(cmp.query()).toBe('alien');
    expect(titles()).toEqual(['Aliens: el regreso']);
  });

  it('keeps the query after a poster refresh', () => {
    const { el, fixture, type, titles, cmp } = setup();
    type('dune');
    (el.querySelector('.movie-row .btn-poster') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(cmp.query()).toBe('dune');
    expect(titles()).toEqual(['Dune']);
    expect(el.querySelector('.movie-row img')).not.toBeNull();
  });

  it('does not break when the edited movie is filtered out', () => {
    const { el, fixture, type, titles, cmp } = setup();
    type('dune');
    (el.querySelector('.movie-row .btn-edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    type('alien');
    expect(cmp.editingId()).toBe(4);
    expect(titles()).toEqual(['Alien', 'Aliens: el regreso']);
  });
});
