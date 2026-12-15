import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genre: 'Ciencia ficción', classification: 'ATP' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genre: 'Terror', classification: '+18' };

function setup(overrides: Record<string, unknown> = {}) {
  const svc = {
    getMovies: vi.fn(() => of([dune, alien])),
    createMovie: vi.fn(),
    deleteMovie: vi.fn(),
    ...overrides
  };
  TestBed.configureTestingModule({ providers: [{ provide: MovieService, useValue: svc }] });
  const fixture = TestBed.createComponent(AdminPeliculasComponent);
  fixture.detectChanges();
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

  it('asks for confirmation before deleting and can cancel', () => {
    const { el, svc, fixture } = setup();
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('¿Eliminar?');
    expect(svc.deleteMovie).not.toHaveBeenCalled();
    (el.querySelector('.btn-confirm-no') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('¿Eliminar?');
    expect(rows(el)).toHaveLength(2);
  });

  it('removes the row after a successful delete', () => {
    const { el, svc, fixture } = setup({ deleteMovie: vi.fn(() => of(dune)) });
    (el.querySelector('.btn-delete') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('.btn-confirm-yes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(svc.deleteMovie).toHaveBeenCalledWith(1);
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
    expect(el.querySelector('.alert-error')?.textContent).toContain(msg);
  });
});
