import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción', 'Aventura'], classification: '+13', description: 'Arena' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genres: ['Terror'], classification: '+18' };

function setup(overrides: Record<string, unknown> = {}) {
  const svc = {
    getMovies: vi.fn(() => of([dune, alien])),
    createMovie: vi.fn(),
    updateMovie: vi.fn(),
    getImpact: vi.fn(() => of({ functions: 0, upcomingFunctions: 0, ticketsSold: 0, upcomingTicketsSold: 0 })),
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
const submitBtn = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('form button[type=submit]')!;

describe('AdminPeliculasComponent edit', () => {
  it('prefills the form from the movie', () => {
    const { cmp } = setup();
    cmp.openEdit(1);
    expect(cmp.formOpen()).toBe(true);
    expect(cmp.title()).toBe('Dune');
    expect(cmp.genres()).toEqual(['Ciencia ficción', 'Aventura']);
    expect(cmp.lengthMin()).toBe(155);
    expect(cmp.classification()).toBe('+13');
    expect(cmp.description()).toBe('Arena');
  });

  it('prefills an empty description when missing', () => {
    const { cmp } = setup();
    cmp.openEdit(2);
    expect(cmp.description()).toBe('');
  });

  it('is not dirty until something changes, and ignores surrounding whitespace', () => {
    const { cmp } = setup();
    cmp.openEdit(1);
    expect(cmp.changed()).toBe(false);
    cmp.title.set('  Dune  ');
    cmp.description.set(' Arena ');
    expect(cmp.changed()).toBe(false);
    cmp.title.set('Dune 2');
    expect(cmp.changed()).toBe(true);
  });

  it('detects genre order, length, classification and description changes', () => {
    const { cmp } = setup();
    cmp.openEdit(1);
    cmp.genres.set(['Aventura', 'Ciencia ficción']);
    expect(cmp.changed()).toBe(true);
    cmp.genres.set([...dune.genres]);
    cmp.lengthMin.set(156);
    expect(cmp.changed()).toBe(true);
    cmp.lengthMin.set(155);
    cmp.classification.set('ATP');
    expect(cmp.changed()).toBe(true);
    cmp.classification.set('+13');
    cmp.description.set('Otra');
    expect(cmp.changed()).toBe(true);
    cmp.description.set('Arena');
    expect(cmp.changed()).toBe(false);
  });

  it('does not call the service when nothing changed', () => {
    const { cmp, svc } = setup();
    cmp.openEdit(1);
    cmp.update();
    expect(svc.updateMovie).not.toHaveBeenCalled();
  });

  it('success replaces the movie in place, closes the form and shows a message', () => {
    const saved = { ...dune, title: 'Dune: Parte 1', lengthMin: 160 };
    const { cmp, svc, fixture, el } = setup({ updateMovie: vi.fn(() => of(saved)) });
    cmp.openEdit(1);
    cmp.title.set(' Dune: Parte 1 ');
    cmp.lengthMin.set(160);
    cmp.update();
    fixture.detectChanges();
    expect(svc.updateMovie).toHaveBeenCalledWith(1, {
      title: 'Dune: Parte 1', genres: ['Ciencia ficción', 'Aventura'], lengthMin: 160, classification: '+13', description: 'Arena'
    });
    expect(cmp.movies()).toEqual([saved, alien]);
    expect(cmp.formOpen()).toBe(false);
    expect(cmp.saving()).toBe(false);
    expect(cmp.title()).toBe('');
    expect(el.querySelector('.alert-success')!.textContent).toContain('Película «Dune: Parte 1» actualizada.');
    expect(rows(el)[0]).toContain('Dune: Parte 1');
  });

  it('flushes a pending genre before saving', () => {
    const { cmp, svc } = setup({ updateMovie: vi.fn(() => of(dune)) });
    cmp.openEdit(1);
    cmp.genreInput.set('Drama');
    cmp.update();
    expect(svc.updateMovie.mock.calls[0][1].genres).toEqual(['Ciencia ficción', 'Aventura', 'Drama']);
  });

  it('omits an emptied description from the payload', () => {
    const { cmp, svc } = setup({ updateMovie: vi.fn(() => of(dune)) });
    cmp.openEdit(1);
    cmp.description.set('  ');
    cmp.update();
    expect('description' in svc.updateMovie.mock.calls[0][1]).toBe(false);
  });

  it('404 closes the form, removes the movie and shows an error', () => {
    const { cmp, fixture, el } = setup({ updateMovie: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))) });
    cmp.openEdit(1);
    cmp.title.set('Otra');
    cmp.update();
    fixture.detectChanges();
    expect(cmp.formOpen()).toBe(false);
    expect(cmp.saving()).toBe(false);
    expect(cmp.movies().map(m => m.id)).toEqual([2]);
    expect(el.querySelector('.alert-error')!.textContent).toContain('La película ya no existe.');
  });

  it('409 keeps the form open with the data and shows the server message', () => {
    const msg = 'La nueva duración se superpone con otra función.';
    const { cmp, fixture, el } = setup({
      updateMovie: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: { error: msg, status: 409 } })))
    });
    cmp.openEdit(1);
    cmp.lengthMin.set(300);
    cmp.update();
    fixture.detectChanges();
    expect(cmp.formOpen()).toBe(true);
    expect(cmp.lengthMin()).toBe(300);
    expect(cmp.saving()).toBe(false);
    expect(cmp.movies()[0]).toEqual(dune);
    expect(el.querySelector('.alert-error')!.textContent).toContain(msg);
  });

  it('uses the fallback message on unknown errors', () => {
    const { cmp } = setup({ updateMovie: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))) });
    cmp.openEdit(1);
    cmp.title.set('X');
    cmp.update();
    expect(cmp.message()).toEqual({ type: 'error', text: 'No pudimos guardar los cambios. Intentá de nuevo.' });
    expect(cmp.formOpen()).toBe(true);
  });

  it('cancel resets and closes; then a new movie form is empty', () => {
    const { cmp } = setup();
    cmp.openEdit(1);
    cmp.cancelForm();
    expect(cmp.formOpen()).toBe(false);
    expect(cmp.title()).toBe('');
    cmp.openEdit(1);
    cmp.openForm();
    expect(cmp.editingId()).toBeNull();
    expect(cmp.title()).toBe('');
    expect(cmp.genres()).toEqual([]);
    expect(cmp.lengthMin()).toBeNull();
    expect(cmp.classification()).toBe('ATP');
    expect(cmp.description()).toBe('');
  });

  it('create still works after an edit was opened and cancelled', () => {
    const created = { id: 3, title: 'Nueva', lengthMin: 100, genres: ['Drama'], classification: 'ATP' };
    const { cmp, svc } = setup({ createMovie: vi.fn(() => of(created)) });
    cmp.openEdit(1);
    cmp.cancelForm();
    cmp.openForm();
    cmp.title.set('Nueva'); cmp.genres.set(['Drama']); cmp.lengthMin.set(100);
    cmp.create();
    expect(svc.createMovie).toHaveBeenCalled();
    expect(svc.updateMovie).not.toHaveBeenCalled();
    expect(cmp.movies()).toHaveLength(3);
  });

  it('deleting the movie being edited closes the form', () => {
    const { cmp } = setup({ deleteMovie: vi.fn(() => of(dune)) });
    cmp.openEdit(1);
    cmp.askDelete(1);
    cmp.confirmDelete(1);
    expect(cmp.formOpen()).toBe(false);
    expect(cmp.editingId()).toBeNull();
    expect(cmp.title()).toBe('');
  });

  it('deleting another movie keeps the edit form open', () => {
    const { cmp } = setup({ deleteMovie: vi.fn(() => of(alien)) });
    cmp.openEdit(1);
    cmp.askDelete(2);
    cmp.confirmDelete(2);
    expect(cmp.formOpen()).toBe(true);
    expect(cmp.title()).toBe('Dune');
  });

  it('ignores a second submit while saving', () => {
    const s = new Subject<typeof dune>();
    const { cmp, svc } = setup({ updateMovie: vi.fn(() => s) });
    cmp.openEdit(1);
    cmp.title.set('Z');
    cmp.update();
    cmp.update();
    expect(svc.updateMovie).toHaveBeenCalledTimes(1);
    expect(cmp.saving()).toBe(true);
  });
});
