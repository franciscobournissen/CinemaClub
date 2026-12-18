import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas';
import { MovieService } from '../../services/movie.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción', 'Aventura'], classification: '+13', description: 'Arena' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genres: ['Terror'], classification: '+18' };

function setup() {
  const svc = {
    getMovies: () => of([dune, alien]),
    createMovie: vi.fn(),
    updateMovie: vi.fn(() => of({ ...dune, title: 'Dune 2' })),
    getImpact: vi.fn(),
    deleteMovie: vi.fn()
  };
  TestBed.configureTestingModule({ providers: [{ provide: MovieService, useValue: svc }] });
  const fixture = TestBed.createComponent(AdminPeliculasComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, svc };
}

describe('AdminPeliculas edit DOM', () => {
  it('renders an Editar button per row next to Eliminar', () => {
    const { el } = setup();
    const btns = Array.from(el.querySelectorAll<HTMLButtonElement>('.movie-row .btn-edit'));
    expect(btns).toHaveLength(2);
    expect(btns[0].textContent!.trim()).toBe('Editar');
    expect(btns[0].classList.contains('btn-secondary')).toBe(true);
    expect(btns[0].nextElementSibling!.classList.contains('btn-delete')).toBe(true);
  });

  it('opens the shared form prefilled with edit heading and buttons', () => {
    const { fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('form')).toHaveLength(1);
    expect(el.querySelector('#movie-form-panel h2')!.textContent!.trim()).toBe('Editar película');
    expect(el.querySelector<HTMLInputElement>('#movie-title')!.value).toBe('Dune');
    expect(el.querySelector<HTMLInputElement>('#movie-length')!.value).toBe('155');
    expect(el.querySelector<HTMLSelectElement>('#movie-class')!.value).toBe('+13');
    expect(el.querySelector<HTMLTextAreaElement>('#movie-desc')!.value).toBe('Arena');
    expect(Array.from(el.querySelectorAll('.genre-chip span')).map(s => s.textContent)).toEqual(['Ciencia ficción', 'Aventura']);
    const submit = el.querySelector<HTMLButtonElement>('form button[type=submit]')!;
    expect(submit.textContent!.trim()).toBe('Guardar cambios');
    expect(submit.disabled).toBe(true);
  });

  it('enables submit after a change and shows Guardando… while saving', () => {
    const { fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#movie-title')!;
    input.value = 'Dune 2';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const submit = el.querySelector<HTMLButtonElement>('form button[type=submit]')!;
    expect(submit.disabled).toBe(false);
    fixture.componentInstance.saving.set(true);
    fixture.detectChanges();
    expect(submit.textContent!.trim()).toBe('Guardando…');
    expect(el.querySelector<HTMLButtonElement>('.btn-edit')!.disabled).toBe(true);
  });

  it('Nueva película after edit shows the create heading and an empty form', () => {
    const { fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.btn-cancel-form')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.btn-new')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#movie-form-panel h2')!.textContent!.trim()).toBe('Nueva película');
    expect(el.querySelector<HTMLInputElement>('#movie-title')!.value).toBe('');
    expect(el.querySelector('form button[type=submit]')!.textContent!.trim()).toBe('Crear película');
  });

  it('saving from the DOM closes the form and shows the success message', () => {
    const { fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#movie-title')!;
    input.value = 'Dune 2';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('.alert-success')!.textContent).toContain('Película «Dune 2» actualizada.');
  });
});
