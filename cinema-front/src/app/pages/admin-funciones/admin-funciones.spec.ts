import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminFuncionesComponent } from './admin-funciones';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción'], classification: 'ATP' };
const roomA = { id: 5, name: 'Sala A - IMAX', totalRows: 10, totalCols: 12 };
const past = { id: 10, movie: dune, room: roomA, startTime: '2020-01-01T20:00:00', price: 3000 };
const later = { id: 11, movie: dune, room: roomA, startTime: '2099-12-20T20:00:00', price: 4200 };
const sooner = { id: 12, movie: { ...dune, title: 'Alien' }, room: roomA, startTime: '2098-01-01T10:00:00', price: 1000 };

function setup(fn: Record<string, unknown> = {}, open = true) {
  const fs = {
    getAllFunctions: vi.fn(() => of([later, past, sooner])),
    checkFunction: vi.fn(() => of({ endTime: '2099-12-20T22:35:00', errors: [] })),
    createFunction: vi.fn(() => of(later)),
    getImpact: vi.fn(() => of({ ticketsSold: 0, started: true })),
    deleteFunction: vi.fn(() => of(later)),
    ...fn
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: FunctionService, useValue: fs },
      { provide: MovieService, useValue: { getMovies: () => of([dune]) } },
      { provide: RoomService, useValue: { getRooms: () => of([roomA]) } }
    ]
  });
  const fixture = TestBed.createComponent(AdminFuncionesComponent);
  fixture.detectChanges();
  const cmp = fixture.componentInstance;
  if (open) { cmp.openForm(); fixture.detectChanges(); }
  const el = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const fill = () => {
    cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('4200');
    fixture.detectChanges();
  };
  return { fixture, cmp, fs, el, q, fill };
}

const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.function-row')).map(r => r.textContent ?? '');

describe('AdminFuncionesComponent', () => {
  it('lists all functions sorted by start time and marks past ones', () => {
    const { el } = setup();
    const r = rows(el);
    expect(r).toHaveLength(3);
    expect(r[0]).toContain('Dune');
    expect(r[0]).toContain('Finalizada');
    expect(r[1]).toContain('Alien');
    expect(r[1]).not.toContain('Finalizada');
    expect(r[1]).toContain('$1.000');
    expect(r[2]).toContain('$4.200');
  });

  it('shows the empty state', () => {
    const { el } = setup({ getAllFunctions: () => of([]) });
    expect(el.textContent).toContain('Todavía no hay funciones.');
  });

  it('cannot go to review while the form is invalid', () => {
    const { cmp, fs, fixture, q } = setup();
    expect(q<HTMLButtonElement>('.btn-review').disabled).toBe(true);
    cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('0');
    fixture.detectChanges();
    expect(q<HTMLButtonElement>('.btn-review').disabled).toBe(true);
    cmp.review();
    expect(fs.checkFunction).not.toHaveBeenCalled();
    expect(cmp.step()).toBe('form');
  });

  it('review shows the summary and calls check with the right body', () => {
    const { cmp, fs, fixture, el, fill, q } = setup();
    fill();
    q<HTMLButtonElement>('.btn-review').click();
    fixture.detectChanges();
    expect(fs.checkFunction).toHaveBeenCalledWith({ movieId: 1, roomId: 5, startTime: '2099-12-20T20:00:00', price: 4200 });
    expect(cmp.step()).toBe('review');
    const d = el.querySelector('[role=alertdialog]')!;
    expect(d.querySelector('.dialog-title')!.textContent).toContain('Revisá los datos antes de publicar');
    expect(el.querySelector('#function-form-panel form')).not.toBeNull();
    expect(d.textContent).toContain('Dune');
    expect(d.textContent).toContain('120 butacas');
    expect(d.textContent).toContain('Al confirmar, la función se publica');
    expect(fs.createFunction).not.toHaveBeenCalled();
  });

  it('blocks publishing when the check returns errors', () => {
    const msg = 'La sala está ocupada.';
    const { cmp, fs, fixture, el, fill } = setup({ checkFunction: vi.fn(() => of({ endTime: '2099-12-20T22:35:00', errors: [msg] })) });
    fill();
    cmp.review();
    fixture.detectChanges();
    expect(el.querySelector('.check-errors')?.textContent).toContain(msg);
    expect((el.querySelector('.btn-publish') as HTMLButtonElement).disabled).toBe(true);
    expect(el.querySelector('.confirm-check')).toBeNull();
    cmp.publish();
    expect(fs.createFunction).not.toHaveBeenCalled();
    expect((el.querySelector('.btn-back') as HTMLButtonElement).disabled).toBe(false);
  });

  it('publishing requires the checkbox and creates exactly once', () => {
    const { cmp, fs, fixture, el, fill } = setup();
    fill();
    cmp.review();
    fixture.detectChanges();
    const publish = el.querySelector('.btn-publish') as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    cmp.publish();
    expect(fs.createFunction).not.toHaveBeenCalled();
    const cb = el.querySelector('.confirm-check input') as HTMLInputElement;
    cb.click();
    fixture.detectChanges();
    expect(publish.disabled).toBe(false);
    publish.click();
    fixture.detectChanges();
    expect(fs.createFunction).toHaveBeenCalledTimes(1);
    expect(fs.createFunction).toHaveBeenCalledWith(1, 5, { startTime: '2099-12-20T20:00:00', price: 4200 });
    expect(cmp.step()).toBe('form');
    expect(cmp.movieId()).toBeNull();
    expect(cmp.price()).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Función publicada.');
    expect(fs.getAllFunctions).toHaveBeenCalledTimes(2);
  });

  it('editing after review forces a new check', () => {
    const { cmp, fs, fixture } = setup();
    cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('4200');
    cmp.review();
    cmp.confirmed.set(true);
    cmp.backToEdit();
    expect(cmp.step()).toBe('form');
    expect(cmp.price()).toBe(4200);
    expect(cmp.check()).toBeNull();
    expect(cmp.confirmed()).toBe(false);
    cmp.onPrice('5000');
    cmp.publish();
    expect(fs.createFunction).not.toHaveBeenCalled();
    cmp.review();
    fixture.detectChanges();
    expect(fs.checkFunction).toHaveBeenCalledTimes(2);
    expect(fs.checkFunction).toHaveBeenLastCalledWith(expect.objectContaining({ price: 5000 }));
    expect(cmp.confirmed()).toBe(false);
  });

  it('keeps data and shows the message when publishing fails with 409', () => {
    const msg = 'Sala ocupada en ese horario';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
    const { cmp, fixture, el, fill } = setup({ createFunction: vi.fn(() => throwError(() => err)) });
    fill();
    cmp.review();
    cmp.confirmed.set(true);
    cmp.publish();
    fixture.detectChanges();
    expect(cmp.step()).toBe('review');
    expect(cmp.price()).toBe(4200);
    expect(el.querySelector('[role=alertdialog] .review-error')?.textContent).toContain(msg);
  });

  it('opens a delete modal naming the function, with the irreversible warning', () => {
    const { fixture, fs, el, q } = setup();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    q<HTMLButtonElement>('.btn-delete').click(); // first row = past (Dune, Sala A, 2020)
    fixture.detectChanges();
    const d = el.querySelector('[role=alertdialog]')!;
    expect(d.querySelector('.dialog-title')!.textContent).toContain('¿Eliminar función?');
    const item = d.querySelector('.delete-item')!.textContent!.replace(/\s+/g, ' ');
    expect(item).toContain('«Dune» · Sala A - IMAX · ');
    expect(item).toContain('2020');
    expect(d.textContent).toContain('Esta acción no se puede deshacer.');
    expect(d.querySelector('.btn-confirm-yes')!.textContent!.trim()).toBe('Sí, eliminar');
    expect(fs.deleteFunction).not.toHaveBeenCalled();
  });

  it('Cancelar, Escape and backdrop click do not delete', () => {
    const { fixture, fs, el, q } = setup();
    const open = () => { q<HTMLButtonElement>('.btn-delete').click(); fixture.detectChanges(); };
    open();
    q<HTMLButtonElement>('.btn-confirm-no').click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    open();
    el.querySelector('[role=alertdialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    open();
    q<HTMLElement>('.dialog-backdrop').click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).not.toBeNull();
    expect(fs.deleteFunction).not.toHaveBeenCalled();
    expect(rows(el)).toHaveLength(3);
  });

  it('removes the row after a successful delete', () => {
    const { fixture, fs, el, q } = setup();
    q<HTMLButtonElement>('.btn-delete').click(); // first row = past (id 10)
    fixture.detectChanges();
    q<HTMLButtonElement>('.btn-confirm-yes').click();
    fixture.detectChanges();
    expect(fs.deleteFunction).toHaveBeenCalledTimes(1);
    expect(fs.deleteFunction).toHaveBeenCalledWith(10);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(rows(el)).toHaveLength(2);
  });

  it('keeps the row and shows a generic message when delete fails', () => {
    const err = new HttpErrorResponse({ status: 500 });
    const { fixture, el, q } = setup({ deleteFunction: vi.fn(() => throwError(() => err)) });
    q<HTMLButtonElement>('.btn-delete').click();
    fixture.detectChanges();
    q<HTMLButtonElement>('.btn-confirm-yes').click();
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(3);
    expect(el.querySelector('.alert-error')?.textContent).toContain('No pudimos eliminar la función.');
  });

  it('removes the row with a message on delete 404', () => {
    const err = new HttpErrorResponse({ status: 404 });
    const { fixture, el, q } = setup({ deleteFunction: vi.fn(() => throwError(() => err)) });
    q<HTMLButtonElement>('.btn-delete').click();
    fixture.detectChanges();
    q<HTMLButtonElement>('.btn-confirm-yes').click();
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('.alert-error')?.textContent).toContain('La función ya no existe.');
  });

  describe('collapsible form', () => {
    it('is hidden by default and only shows the "Nueva función" button', () => {
      const { el } = setup({}, false);
      expect(el.querySelector('form')).toBeNull();
      const btn = el.querySelector('.btn-new') as HTMLButtonElement;
      expect(btn.textContent!.trim()).toBe('Nueva función');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
      expect(btn.getAttribute('aria-controls')).toBe('function-form-panel');
    });

    it('opens on click, hides the button and focuses the first field', () => {
      const { el, fixture } = setup({}, false);
      document.body.appendChild(el);
      (el.querySelector('.btn-new') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
      expect(el.querySelector('.btn-new')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('#fn-movie'));
      el.remove();
    });

    it('Cancelar closes the form and resets values', () => {
      const { cmp, el, fixture, fill, q } = setup();
      fill();
      q<HTMLButtonElement>('.btn-cancel-form').click();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(cmp.movieId()).toBeNull();
      expect(cmp.roomId()).toBeNull();
      expect(cmp.startTime()).toBe('');
      expect(cmp.price()).toBeNull();
    });

    it('closing from the review step resets the review', () => {
      const { cmp, el, fixture, fill } = setup();
      fill();
      cmp.review();
      cmp.confirmed.set(true);
      fixture.detectChanges();
      expect(cmp.step()).toBe('review');
      cmp.backToEdit();
      cmp.cancelForm();
      fixture.detectChanges();
      expect(cmp.step()).toBe('form');
      expect(cmp.check()).toBeNull();
      expect(cmp.confirmed()).toBe(false);
      expect(el.querySelector('form')).toBeNull();
    });

    it('reopening after cancel shows the empty form on the form step', () => {
      const { cmp, fixture, fill, q } = setup();
      fill();
      cmp.review();
      fixture.detectChanges();
      cmp.cancelForm();
      cmp.openForm();
      fixture.detectChanges();
      expect(cmp.step()).toBe('form');
      expect(q<HTMLSelectElement>('#fn-movie').value).toBe('');
    });

    it('publishing closes the form and keeps the success message', () => {
      const { cmp, el, fixture, fill } = setup();
      fill();
      cmp.review();
      cmp.confirmed.set(true);
      cmp.publish();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelector('.btn-publish')).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Función publicada.');
    });

    it('keeps the panel open when publishing fails', () => {
      const err = new HttpErrorResponse({ status: 409, error: { error: 'ocupada' } });
      const { cmp, el, fixture, fill } = setup({ createFunction: vi.fn(() => throwError(() => err)) });
      fill();
      cmp.review();
      cmp.confirmed.set(true);
      cmp.publish();
      fixture.detectChanges();
      expect(el.querySelector('.btn-publish')).not.toBeNull();
    });

    it('both steps use the shared .form-actions container', () => {
      const { cmp, el, fixture, fill } = setup();
      expect(el.querySelectorAll('.form-actions .btn-cancel-form')).toHaveLength(1);
      fill();
      cmp.review();
      fixture.detectChanges();
      expect(el.querySelectorAll('.form-actions .btn-back, .form-actions .btn-publish')).toHaveLength(2);
    });
  });
});
