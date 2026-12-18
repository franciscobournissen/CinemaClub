import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genre: 'Ciencia ficción', classification: 'ATP' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genre: 'Terror', classification: '+18' };

function setup(overrides: Record<string, unknown> = {}, open = true) {
  const svc = {
    getMovies: vi.fn(() => of([dune, alien])),
    createMovie: vi.fn(),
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
    cmp.genre.set('Drama');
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
    const created = { id: 3, title: 'Heat', lengthMin: 170, genre: 'Acción', classification: 'ATP' };
    const { cmp, svc, el, fixture } = setup({ createMovie: vi.fn(() => of(created)) });
    cmp.title.set(' Heat ');
    cmp.genre.set('Acción');
    cmp.lengthMin.set(170);
    cmp.create();
    fixture.detectChanges();
    expect(svc.createMovie).toHaveBeenCalledWith({ title: 'Heat', genre: 'Acción', lengthMin: 170, classification: 'ATP' });
    expect(rows(el)).toHaveLength(3);
    expect(cmp.title()).toBe('');
    expect(cmp.lengthMin()).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Heat');
  });

  it('shows the backend message when creating fails', () => {
    const err = new HttpErrorResponse({ status: 400, error: 'Título inválido' });
    const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => throwError(() => err)) });
    cmp.title.set('A');
    cmp.genre.set('B');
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

  it('keeps the row and shows the message on a 409', () => {
    const msg = 'No se puede eliminar «Dune»: tiene 3 funciones programadas.';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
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
      cmp.title.set('X'); cmp.genre.set('Drama'); cmp.lengthMin.set(50); cmp.description.set('d');
      fixture.detectChanges();
      (el.querySelector('.btn-cancel-form') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(cmp.title()).toBe('');
      expect(cmp.genre()).toBe('');
      expect(cmp.lengthMin()).toBeNull();
      expect(cmp.description()).toBe('');
      expect(el.querySelector('.btn-new')).not.toBeNull();
    });

    it('a successful create closes the form and keeps the success message', () => {
      const created = { id: 3, title: 'Heat', lengthMin: 170, genre: 'Acción', classification: 'ATP' };
      const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => of(created)) });
      cmp.title.set('Heat'); cmp.genre.set('Acción'); cmp.lengthMin.set(170);
      cmp.create();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Heat');
    });

    it('keeps the form open when creating fails', () => {
      const err = new HttpErrorResponse({ status: 400, error: 'Título inválido' });
      const { cmp, el, fixture } = setup({ createMovie: vi.fn(() => throwError(() => err)) });
      cmp.title.set('A'); cmp.genre.set('B'); cmp.lengthMin.set(20);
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
});
