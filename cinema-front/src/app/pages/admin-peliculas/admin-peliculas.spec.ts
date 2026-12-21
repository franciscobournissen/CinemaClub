import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción', 'Aventura'], classification: 'ATP' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genres: ['Terror'], classification: '+18' };

function setup(overrides: Record<string, unknown> = {}, open = true) {
  const svc = {
    getMovies: vi.fn(() => of([dune, alien])),
    createMovie: vi.fn(),
    getImpact: vi.fn(() => of({ functions: 0, upcomingFunctions: 0, ticketsSold: 0, upcomingTicketsSold: 0 })),
    deleteMovie: vi.fn(),
    ...overrides
  };
  TestBed.configureTestingModule({ providers: [{ provide: MovieService, useValue: svc }] });
  const fixture = TestBed.createComponent(AdminPeliculasComponent);
  fixture.detectChanges();
  if (open) { fixture.componentInstance.openForm(); fixture.detectChanges(); }
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, cmp: fixture.componentInstance, svc, el };
}

const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.movie-row')).map(r => r.textContent);

describe('AdminPeliculasComponent', () => {
  it('lists movies', () => {
    const { el } = setup();
    expect(rows(el)).toHaveLength(2);
    expect(rows(el)[0]).toContain('Dune');
    expect(rows(el)[0]).toContain('155 min');
    expect(rows(el)[0]).toContain('Ciencia ficción · Aventura');
  });

  it('shows the empty state', () => {
    const { el } = setup({ getMovies: () => of([]) });
    expect(el.textContent).toContain('Todavía no hay películas.');
  });

  it('shows a load error', () => {
    const { el } = setup({ getMovies: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(el.textContent).toContain('No pudimos cargar las películas.');
  });

  it('cannot submit an invalid form', () => {
    const { cmp, svc, fixture, el } = setup();
    const btn = el.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    cmp.title.set('X');
    cmp.genres.set(['Drama']);
    cmp.lengthMin.set(9);
    fixture.detectChanges();
    expect(btn.disabled).toBe(true);
    cmp.create();
    expect(svc.createMovie).not.toHaveBeenCalled();
    cmp.lengthMin.set(10);
    fixture.detectChanges();
    expect(btn.disabled).toBe(false);
  });

  it('creating adds the movie and clears the form', () => {
    const created = { id: 3, title: 'Heat', lengthMin: 170, genres: ['Acción'], classification: 'ATP' };
    const { cmp, svc, el, fixture } = setup({ createMovie: vi.fn(() => of(created)) });
    cmp.title.set(' Heat ');
    cmp.genres.set(['Acción']);
    cmp.lengthMin.set(170);
    cmp.create();
    fixture.detectChanges();
    expect(svc.createMovie).toHaveBeenCalledWith({ title: 'Heat', genres: ['Acción'], lengthMin: 170, classification: 'ATP' });
    expect(rows(el)).toHaveLength(3);
    expect(cmp.title()).toBe('');
    expect(cmp.lengthMin()).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Heat');
  });

  it('shows the backend message when creating fails', () => {
    const err = new HttpErrorResponse({ status: 400, error: 'Título inválido' });
    const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => throwError(() => err)) });
    cmp.title.set('A');
    cmp.genres.set(['B']);
    cmp.lengthMin.set(20);
    cmp.create();
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')?.textContent).toContain('Título inválido');
    expect(rows(el)).toHaveLength(2);
    expect(cmp.title()).toBe('A');
  });

  it('opens a delete modal naming the movie, with the irreversible warning; row buttons stay plain', () => {
    const { el, svc, fixture } = setup();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(el.querySelector('.btn-delete')!.textContent!.trim()).toBe('Eliminar');
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    const d = el.querySelector('[role=alertdialog]')!;
    expect(d.querySelector('.dialog-title')!.textContent).toContain('¿Eliminar película?');
    expect(d.textContent).toContain('«Dune»');
    expect(d.textContent).toContain('Esta acción no se puede deshacer.');
    expect(d.querySelector('.btn-confirm-yes')!.textContent!.trim()).toBe('Sí, eliminar');
    expect(d.querySelector('.btn-confirm-yes')!.classList).toContain('btn-danger');
    expect(svc.deleteMovie).not.toHaveBeenCalled();
    expect(el.querySelector('.confirm')).toBeNull();
  });

  it('Cancelar, Escape and backdrop click do not delete', () => {
    const { el, svc, fixture } = setup();
    const open = () => { (el.querySelector('.btn-delete') as HTMLButtonElement).click(); fixture.detectChanges(); };
    open();
    (el.querySelector('.btn-confirm-no') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    open();
    el.querySelector('[role=alertdialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    open();
    (el.querySelector('.dialog-backdrop') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).not.toBeNull();
    expect(svc.deleteMovie).not.toHaveBeenCalled();
    expect(rows(el)).toHaveLength(2);
  });

  it('removes the row after a successful delete', () => {
    const { el, svc, fixture } = setup({ deleteMovie: vi.fn(() => of(dune)) });
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('.btn-confirm-yes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(svc.deleteMovie).toHaveBeenCalledTimes(1);
    expect(svc.deleteMovie).toHaveBeenCalledWith(1);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(rows(el)).toHaveLength(1);
    expect(rows(el)[0]).toContain('Alien');
  });

  it('keeps the row and shows a generic message when delete fails', () => {
    const msg = 'No pudimos eliminar la película. Intentá de nuevo.';
    const err = new HttpErrorResponse({ status: 500 });
    const { el, fixture } = setup({ deleteMovie: vi.fn(() => throwError(() => err)) });
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('.btn-confirm-yes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(el.querySelector('.alert-error')?.textContent).toContain(msg);
  });

  it('removes the row with a message on a 404', () => {
    const { el, fixture } = setup({ deleteMovie: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))) });
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('.btn-confirm-yes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(1);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(el.querySelector('.alert-error')?.textContent).toContain('La película ya no existe.');
  });

  describe('delete impact', () => {
    const impact = (o: object = {}) => ({ functions: 0, upcomingFunctions: 0, ticketsSold: 0, upcomingTicketsSold: 0, ...o });
    const openDelete = (overrides: Record<string, unknown> = {}) => {
      const s = setup(overrides);
      (s.el.querySelector('.btn-delete') as HTMLButtonElement).click();
      s.fixture.detectChanges();
      const modal = () => s.el.querySelector('[role=alertdialog]') as HTMLElement | null;
      const yes = () => modal()!.querySelector('.btn-confirm-yes') as HTMLButtonElement;
      return { ...s, modal, yes };
    };
    const txt = (e: Element) => e.textContent!.replace(/\s+/g, ' ');

    it('loading: shows the checking text and disables confirm', () => {
      const pending = new Subject<unknown>();
      const { modal, yes, svc } = openDelete({ getImpact: vi.fn(() => pending) });
      expect(svc.getImpact).toHaveBeenCalledWith(1);
      expect(txt(modal()!)).toContain('Verificando funciones asignadas…');
      expect(yes().disabled).toBe(true);
      yes().click();
      expect(svc.deleteMovie).not.toHaveBeenCalled();
    });

    it('no functions: plain body, no warning, plain success message', () => {
      const { modal, yes, fixture, el, svc } = openDelete({ deleteMovie: vi.fn(() => of(dune)) });
      expect(txt(modal()!)).toContain('Esta acción no se puede deshacer.');
      expect(modal()!.querySelector('.dialog-warnings')).toBeNull();
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteMovie).toHaveBeenCalledTimes(1);
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Película eliminada.');
    });

    it('functions without tickets: plural, upcoming and question', () => {
      const { modal } = openDelete({ getImpact: vi.fn(() => of(impact({ functions: 3, upcomingFunctions: 2 }))) });
      const w = modal()!.querySelector('.dialog-warnings')!;
      expect(w.getAttribute('role')).toBe('alert');
      expect(txt(w)).toContain('¡Atención! Esta película tiene 3 funciones asignadas (2 todavía no empezaron).');
      expect(txt(w)).toContain('Si la eliminás, también se eliminarán esas funciones.');
      expect(txt(w)).not.toContain('entradas');
      expect(txt(modal()!)).toContain('¿Querés eliminarla?');
      expect(modal()!.querySelector('.dialog-title')!.textContent).toContain('¿Eliminar película?');
    });

    it('one function, none upcoming, one ticket: singular wording', () => {
      const { modal } = openDelete({ getImpact: vi.fn(() => of(impact({ functions: 1, ticketsSold: 1 }))) });
      const t = txt(modal()!.querySelector('.dialog-warnings')!);
      expect(t).toContain('Esta película tiene 1 función asignada.');
      expect(t).not.toContain('todavía no');
      expect(t).toContain('Si la eliminás, también se eliminarán esa función y la entrada vendida; los clientes las perderán de «Mis tickets».');
      expect(t).not.toContain('futuras');
    });

    it('tickets and upcoming tickets: full cascade warning and message', () => {
      const { modal, yes, fixture, el, svc } = openDelete({
        getImpact: vi.fn(() => of(impact({ functions: 2, upcomingFunctions: 1, ticketsSold: 5, upcomingTicketsSold: 2 }))),
        deleteMovie: vi.fn(() => of(dune))
      });
      const t = txt(modal()!.querySelector('.dialog-warnings')!);
      expect(t).toContain('Esta película tiene 2 funciones asignadas (1 todavía no empezó).');
      expect(t).toContain('y las 5 entradas vendidas; los clientes las perderán de «Mis tickets».');
      expect(t).toContain('Hay entradas de funciones futuras (2).');
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteMovie).toHaveBeenCalledTimes(1);
      expect(modal()).toBeNull();
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Película eliminada junto con 2 funciones y 5 entradas vendidas.');
    });

    it('singular success message', () => {
      const { yes, fixture, el } = openDelete({
        getImpact: vi.fn(() => of(impact({ functions: 1, ticketsSold: 1 }))),
        deleteMovie: vi.fn(() => of(dune))
      });
      yes().click();
      fixture.detectChanges();
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Película eliminada junto con 1 función y 1 entrada vendida.');
    });

    it('Cancelar and Escape call nothing', () => {
      const { modal, fixture, el, svc } = openDelete({ getImpact: vi.fn(() => of(impact({ functions: 1 }))) });
      (el.querySelector('.btn-confirm-no') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(modal()).toBeNull();
      (el.querySelector('.btn-delete') as HTMLButtonElement).click();
      fixture.detectChanges();
      el.querySelector('[role=alertdialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(modal()).toBeNull();
      expect(svc.deleteMovie).not.toHaveBeenCalled();
    });

    it('impact failure shows the fallback and still allows deleting', () => {
      const { modal, yes, fixture, svc } = openDelete({
        getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))),
        deleteMovie: vi.fn(() => of(dune))
      });
      expect(txt(modal()!)).toContain('No pudimos verificar si tiene funciones asignadas.');
      expect(yes().disabled).toBe(false);
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteMovie).toHaveBeenCalledTimes(1);
    });

    it('impact 404 closes the modal, removes the row and shows the message', () => {
      const { modal, el, svc } = openDelete({ getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))) });
      expect(modal()).toBeNull();
      expect(rows(el)).toHaveLength(1);
      expect(el.querySelector('.alert-error')!.textContent).toContain('La película ya no existe.');
      expect(svc.deleteMovie).not.toHaveBeenCalled();
    });
  });

  describe('collapsible form', () => {
    it('is hidden by default and only shows the "Nueva película" button', () => {
      const { el } = setup({}, false);
      expect(el.querySelector('form')).toBeNull();
      const btn = el.querySelector('.btn-new') as HTMLButtonElement;
      expect(btn.textContent!.trim()).toBe('Nueva película');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
      expect(btn.getAttribute('aria-controls')).toBe('movie-form-panel');
    });

    it('opens on click, hides the button and focuses the first field', () => {
      const { el, fixture } = setup({}, false);
      document.body.appendChild(el);
      (el.querySelector('.btn-new') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
      expect(el.querySelector('#movie-form-panel')).not.toBeNull();
      expect(el.querySelector('.btn-new')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('#movie-title'));
      el.remove();
    });

    it('Cancelar closes the form and resets its values', () => {
      const { cmp, el, fixture } = setup();
      cmp.title.set('X'); cmp.genres.set(['Drama']); cmp.lengthMin.set(50); cmp.description.set('d');
      fixture.detectChanges();
      (el.querySelector('.btn-cancel-form') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(cmp.title()).toBe('');
      expect(cmp.genres()).toEqual([]);
      expect(cmp.genreInput()).toBe('');
      expect(cmp.lengthMin()).toBeNull();
      expect(cmp.description()).toBe('');
      expect(el.querySelector('.btn-new')).not.toBeNull();
    });

    it('a successful create closes the form and keeps the success message', () => {
      const created = { id: 3, title: 'Heat', lengthMin: 170, genres: ['Acción'], classification: 'ATP' };
      const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => of(created)) });
      cmp.title.set('Heat'); cmp.genres.set(['Acción']); cmp.lengthMin.set(170);
      cmp.create();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Heat');
    });

    it('keeps the form open when creating fails', () => {
      const err = new HttpErrorResponse({ status: 400, error: 'Título inválido' });
      const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => throwError(() => err)) });
      cmp.title.set('A'); cmp.genres.set(['B']); cmp.lengthMin.set(20);
      cmp.create();
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
    });

    it('the action buttons use the shared .form-actions container', () => {
      const { el } = setup();
      const box = el.querySelector('form .form-actions')!;
      expect(box.querySelectorAll('button')).toHaveLength(2);
    });
  });

  describe('genres chips input', () => {
    const input = (el: HTMLElement) => el.querySelector('#movie-genre') as HTMLInputElement;
    const type = (el: HTMLElement, fixture: { detectChanges(): void }, v: string) => {
      const i = input(el); i.value = v; i.dispatchEvent(new Event('input')); fixture.detectChanges();
    };
    const key = (el: HTMLElement, fixture: { detectChanges(): void }, k: string) => {
      input(el).dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true })); fixture.detectChanges();
    };
    const chips = (el: HTMLElement) => Array.from(el.querySelectorAll('.genre-chip span')).map(c => c.textContent);
    const hint = (el: HTMLElement) => el.querySelector('.genre-count')!.textContent!.replace(/\s+/g, ' ').trim();

    it('is labelled "Géneros" and starts with "0 de 5 géneros" and no chips', () => {
      const { el } = setup();
      expect(el.querySelector('label[for=movie-genre]')!.textContent).toContain('Géneros');
      expect(hint(el)).toBe('0 de 5 géneros');
      expect(chips(el)).toEqual([]);
      expect(el.querySelectorAll('#genre-options option').length).toBe(12);
    });

    it('adds with Enter, comma and the Agregar button, in order', () => {
      const { el, fixture, cmp } = setup();
      type(el, fixture, 'Acción'); key(el, fixture, 'Enter');
      type(el, fixture, 'Drama,');
      type(el, fixture, 'Comedia');
      (el.querySelector('.btn-add-genre') as HTMLButtonElement).click(); fixture.detectChanges();
      expect(chips(el)).toEqual(['Acción', 'Drama', 'Comedia']);
      expect(cmp.genreInput()).toBe('');
      expect(hint(el)).toBe('3 de 5 géneros');
      expect(el.querySelector('ul.genre-chips')).not.toBeNull();
    });

    it('Enter does not submit the form', () => {
      const { el, fixture, cmp, svc } = setup();
      cmp.title.set('X'); cmp.lengthMin.set(50);
      type(el, fixture, 'Drama');
      const ev = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      input(el).dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
      expect(svc.createMovie).not.toHaveBeenCalled();
    });

    it('ignores duplicates case-insensitively with a hint, and blanks', () => {
      const { el, fixture } = setup();
      type(el, fixture, 'Acción'); key(el, fixture, 'Enter');
      type(el, fixture, ' acción '); key(el, fixture, 'Enter');
      expect(chips(el)).toEqual(['Acción']);
      expect(hint(el)).toContain('ya está agregado');
      type(el, fixture, '   '); key(el, fixture, 'Enter');
      expect(chips(el)).toEqual(['Acción']);
      expect(hint(el)).toBe('1 de 5 géneros');
    });

    it('blocks the 6th genre and disables adding', () => {
      const { el, fixture, cmp } = setup();
      for (const g of ['A', 'B', 'C', 'D', 'E']) { type(el, fixture, g); key(el, fixture, 'Enter'); }
      expect(chips(el)).toHaveLength(5);
      expect(hint(el)).toContain('Máximo 5 géneros');
      expect(input(el).disabled).toBe(true);
      expect((el.querySelector('.btn-add-genre') as HTMLButtonElement).disabled).toBe(true);
      expect(cmp.addGenre('F')).toBe(false);
      expect(cmp.genres()).toHaveLength(5);
    });

    it('rejects genres longer than 50 chars and accepts exactly 50', () => {
      const { cmp } = setup();
      expect(cmp.addGenre('x'.repeat(51))).toBe(false);
      expect(cmp.genres()).toEqual([]);
      expect(cmp.genreHint()).toContain('50');
      expect(cmp.addGenre('y'.repeat(50))).toBe(true);
      expect(cmp.genres()).toEqual(['y'.repeat(50)]);
    });

    it('removes with × (aria-label) and with Backspace on an empty input', () => {
      const { el, fixture } = setup();
      for (const g of ['A', 'B', 'C']) { type(el, fixture, g); key(el, fixture, 'Enter'); }
      const x = el.querySelectorAll('.chip-remove');
      expect(x[1].getAttribute('aria-label')).toBe('Quitar género B');
      (x[1] as HTMLButtonElement).click(); fixture.detectChanges();
      expect(chips(el)).toEqual(['A', 'C']);
      type(el, fixture, 'zz'); key(el, fixture, 'Backspace');
      expect(chips(el)).toEqual(['A', 'C']);
      type(el, fixture, ''); key(el, fixture, 'Backspace');
      expect(chips(el)).toEqual(['A']);
    });

    it('is invalid with no chips and enabled with one', () => {
      const { el, fixture, cmp } = setup();
      cmp.title.set('X'); cmp.lengthMin.set(50); fixture.detectChanges();
      const btn = el.querySelector('button[type=submit]') as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      type(el, fixture, 'Drama'); key(el, fixture, 'Enter');
      expect(btn.disabled).toBe(false);
      (el.querySelector('.chip-remove') as HTMLButtonElement).click(); fixture.detectChanges();
      expect(btn.disabled).toBe(true);
    });

    it('auto-adds pending text on submit and sends genres in order', () => {
      const created = { id: 3, title: 'Heat', lengthMin: 170, genres: ['Acción', 'Drama'], classification: 'ATP' };
      const { el, fixture, cmp, svc } = setup({ createMovie: vi.fn(() => of(created)) });
      cmp.title.set('Heat'); cmp.lengthMin.set(170);
      type(el, fixture, 'Acción'); key(el, fixture, 'Enter');
      type(el, fixture, 'Drama');
      cmp.create(); fixture.detectChanges();
      expect(svc.createMovie).toHaveBeenCalledWith({ title: 'Heat', genres: ['Acción', 'Drama'], lengthMin: 170, classification: 'ATP' });
      expect(cmp.genres()).toEqual([]);
      expect(cmp.genreInput()).toBe('');
    });

    it('typing a single genre and pressing Crear works', () => {
      const created = { id: 3, title: 'Heat', lengthMin: 170, genres: ['Drama'], classification: 'ATP' };
      const { el, fixture, cmp, svc } = setup({ createMovie: vi.fn(() => of(created)) });
      cmp.title.set('Heat'); cmp.lengthMin.set(170);
      type(el, fixture, 'Drama');
      (el.querySelector('button[type=submit]') as HTMLButtonElement).click(); fixture.detectChanges();
      expect(svc.createMovie).toHaveBeenCalledOnce();
      expect(svc.createMovie.mock.calls[0][0].genres).toEqual(['Drama']);
    });

    it('does not submit when the pending text cannot be added (max reached)', () => {
      const { cmp, svc } = setup();
      cmp.title.set('Heat'); cmp.lengthMin.set(170);
      cmp.genres.set(['A', 'B', 'C', 'D', 'E']); cmp.genreInput.set('F');
      cmp.create();
      expect(svc.createMovie).not.toHaveBeenCalled();
    });

    it('keeps chips when the backend rejects, showing its message', () => {
      const err = new HttpErrorResponse({ status: 400, error: { error: 'Máximo 5 géneros por película' } });
      const { el, fixture, cmp } = setup({ createMovie: vi.fn(() => throwError(() => err)) });
      cmp.title.set('Heat'); cmp.lengthMin.set(170); cmp.genres.set(['A', 'B']);
      cmp.create(); fixture.detectChanges();
      expect(el.querySelector('.alert-error')?.textContent).toContain('Máximo 5 géneros por película');
      expect(cmp.genres()).toEqual(['A', 'B']);
    });

    it('Cancelar clears chips and pending text', () => {
      const { el, fixture, cmp } = setup();
      type(el, fixture, 'A'); key(el, fixture, 'Enter'); type(el, fixture, 'pend');
      (el.querySelector('.btn-cancel-form') as HTMLButtonElement).click(); fixture.detectChanges();
      expect(cmp.genres()).toEqual([]);
      expect(cmp.genreInput()).toBe('');
      cmp.openForm(); fixture.detectChanges();
      expect(chips(el)).toEqual([]);
    });

    it('shows the +18 notice when a chip is Terror (any case)', () => {
      const { el, fixture } = setup();
      expect(el.querySelector('.horror-notice')!.textContent!.trim()).toBe('');
      expect(el.textContent).toContain('Terror se marca como +18 automáticamente');
      type(el, fixture, 'tERROR'); key(el, fixture, 'Enter');
      expect(el.querySelector('.horror-notice')!.textContent).toContain('+18');
      (el.querySelector('.chip-remove') as HTMLButtonElement).click(); fixture.detectChanges();
      expect(el.querySelector('.horror-notice')!.textContent!.trim()).toBe('');
    });
  });
});
