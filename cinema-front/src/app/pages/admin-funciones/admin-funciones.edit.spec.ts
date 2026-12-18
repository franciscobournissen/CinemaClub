import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminFuncionesComponent } from './admin-funciones';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';
import { NOW } from '../../utils/function-time';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción'], classification: 'ATP' };
const alien = { id: 2, title: 'Alien', lengthMin: 117, genres: ['Terror'], classification: '+16' };
const room2 = { id: 5, name: 'Sala 2', totalRows: 10, totalCols: 12 };
const imax = { id: 6, name: 'Sala IMAX', totalRows: 15, totalCols: 20 };
const past = { id: 10, movie: dune, room: room2, startTime: '2020-01-01T20:00:00', price: 3000 };
const upcoming = { id: 11, movie: dune, room: room2, startTime: '2099-12-20T20:30:00', price: 3500 };

function setup(fn: Record<string, unknown> = {}) {
  const fs = {
    getAllFunctions: vi.fn(() => of([past, upcoming])),
    checkFunction: vi.fn(() => of({ endTime: '2099-12-20T23:05:00', errors: [], ticketsSold: 0 })),
    createFunction: vi.fn(() => of(upcoming)),
    updateFunction: vi.fn(() => of(upcoming)),
    getImpact: vi.fn(() => of({ ticketsSold: 0, started: false })),
    deleteFunction: vi.fn(() => of(upcoming)),
    ...fn
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: FunctionService, useValue: fs },
      { provide: MovieService, useValue: { getMovies: () => of([dune, alien]) } },
      { provide: RoomService, useValue: { getRooms: () => of([room2, imax]) } },
      { provide: NOW, useValue: () => new Date('2030-01-01T09:00:00') }
    ]
  });
  const fixture = TestBed.createComponent(AdminFuncionesComponent);
  fixture.detectChanges();
  const cmp = fixture.componentInstance;
  const el = fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const edit = () => { q<HTMLButtonElement>('.btn-edit').click(); fixture.detectChanges(); };
  const review = () => { cmp.review(); fixture.detectChanges(); };
  return { fixture, cmp, fs, el, q, edit, review };
}

describe('AdminFunciones edit mode', () => {
  it('shows Editar only on upcoming rows', () => {
    const { el } = setup();
    const rows = Array.from(el.querySelectorAll('.function-row'));
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.btn-edit')).toBeNull();
    expect(rows[0].querySelector('.btn-delete')).not.toBeNull();
    expect(rows[1].querySelector('.btn-edit')?.textContent?.trim()).toBe('Editar');
  });

  it('opens prefilled (local datetime format), focuses first field, hides Nueva función', () => {
    const { el, fixture, q, cmp } = setup();
    document.body.appendChild(el);
    q<HTMLButtonElement>('.btn-edit').click();
    fixture.detectChanges();
    expect(q('.card-title').textContent).toContain('Editar función');
    expect(cmp.startTime()).toBe('2099-12-20T20:30');
    expect(q<HTMLInputElement>('#fn-start').value).toBe('2099-12-20T20:30');
    expect(q<HTMLInputElement>('#fn-price').value).toBe('3500');
    expect(q<HTMLSelectElement>('#fn-movie').value).toBe('1');
    expect(q<HTMLSelectElement>('#fn-room').value).toBe('5');
    expect(el.querySelector('.btn-new')).toBeNull();
    expect(document.activeElement).toBe(q('#fn-movie'));
    el.remove();
  });

  it('Cancelar closes and resets', () => {
    const { cmp, edit, q, fixture, el } = setup();
    edit();
    q<HTMLButtonElement>('.btn-cancel-form').click();
    fixture.detectChanges();
    expect(el.querySelector('form')).toBeNull();
    expect(cmp.editing()).toBeNull();
    expect(cmp.price()).toBeNull();
  });

  it('checks with functionId and shows before → after only for changed fields', () => {
    const { cmp, fs, edit, review, q, el } = setup();
    edit();
    cmp.onPrice('4200');
    cmp.onRoom('6');
    review();
    expect(fs.checkFunction).toHaveBeenCalledWith({ movieId: 1, roomId: 6, startTime: '2099-12-20T20:30:00', price: 4200, functionId: 11 });
    expect(q('[role=alertdialog] .dialog-title').textContent).toContain('Revisá los cambios antes de guardar');
    expect(q('#function-form-panel form')).not.toBeNull();
    expect(q('.diff-price').textContent!.replace(/\s+/g, ' ')).toContain('$3.500 → $4.200');
    expect(q('.diff-room').textContent!.replace(/\s+/g, ' ')).toContain('Sala 2 → Sala IMAX');
    expect(q('.diff-movie').textContent).not.toContain('→');
    expect(q('.diff-start').textContent).not.toContain('→');
    expect(q('.diff-movie').textContent).toContain('Dune');
    expect(el.textContent).toContain('El nuevo precio vale solo para las compras que se hagan desde ahora.');
  });

  it('no changes: says so, no checkbox, saving disabled', () => {
    const { cmp, edit, review, q, el } = setup();
    edit();
    review();
    expect(el.textContent).toContain('No hay cambios para guardar.');
    expect(el.querySelector('.confirm-check')).toBeNull();
    expect(q<HTMLButtonElement>('.btn-publish').disabled).toBe(true);
    cmp.confirmed.set(true);
    expect(cmp.canPublish()).toBe(false);
  });

  it('renders the sold tickets note and no price note when price is unchanged', () => {
    const { cmp, edit, review, q, el } = setup({
      checkFunction: vi.fn(() => of({ endTime: '2099-12-20T23:05:00', errors: [], ticketsSold: 3 }))
    });
    edit();
    cmp.onStart('2099-12-20T21:00');
    review();
    expect(q('.sold-note').textContent).toContain('Esta función ya tiene 3 entradas vendidas: solo se puede modificar el precio. Las entradas ya vendidas conservan el precio que pagaron.');
    expect(el.querySelector('.price-note')).toBeNull();
  });

  it('uses the singular for one ticket and tolerates missing ticketsSold', () => {
    const one = setup({ checkFunction: vi.fn(() => of({ endTime: 'x', errors: [], ticketsSold: 1 })) });
    one.edit(); one.cmp.onPrice('1'); one.review();
    expect(one.q('.sold-note').textContent).toContain('1 entrada vendida:');
    TestBed.resetTestingModule();
    const none = setup({ checkFunction: vi.fn(() => of({ endTime: 'x', errors: [] })) });
    none.edit(); none.cmp.onPrice('1'); none.review();
    expect(none.el.querySelector('.sold-note')).toBeNull();
  });

  it('backend errors block saving', () => {
    const { cmp, fs, edit, review, q, el } = setup({
      checkFunction: vi.fn(() => of({ endTime: 'x', errors: ['La sala está ocupada.'], ticketsSold: 0 }))
    });
    edit();
    cmp.onPrice('4200');
    review();
    expect(q('.check-errors').textContent).toContain('La sala está ocupada.');
    expect(el.querySelector('.confirm-check')).toBeNull();
    expect(q<HTMLButtonElement>('.btn-publish').disabled).toBe(true);
    cmp.confirmed.set(true);
    cmp.publish();
    expect(fs.updateFunction).not.toHaveBeenCalled();
  });

  it('saves once with the right id/body, closes, refreshes and reports success', () => {
    const { cmp, fs, fixture, edit, review, q, el } = setup();
    edit();
    cmp.onPrice('4200');
    review();
    expect(q<HTMLButtonElement>('.btn-publish').textContent).toContain('Confirmar y guardar cambios');
    expect(q<HTMLButtonElement>('.btn-publish').disabled).toBe(true);
    q<HTMLInputElement>('.confirm-check input').click();
    fixture.detectChanges();
    q<HTMLButtonElement>('.btn-publish').click();
    fixture.detectChanges();
    expect(fs.updateFunction).toHaveBeenCalledTimes(1);
    expect(fs.updateFunction).toHaveBeenCalledWith(11, { movieId: 1, roomId: 5, startTime: '2099-12-20T20:30:00', price: 4200 });
    expect(fs.createFunction).not.toHaveBeenCalled();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Función actualizada.');
    expect(fs.getAllFunctions).toHaveBeenCalledTimes(2);
    expect(cmp.editing()).toBeNull();
  });

  it('409 on save keeps the data and shows the message in the review', () => {
    const msg = 'No se puede cambiar la película, la sala ni el horario.';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
    const { cmp, fixture, edit, review, q } = setup({ updateFunction: vi.fn(() => throwError(() => err)) });
    edit();
    cmp.onPrice('4200');
    review();
    cmp.confirmed.set(true);
    cmp.publish();
    fixture.detectChanges();
    expect(cmp.step()).toBe('review');
    expect(cmp.price()).toBe(4200);
    expect(cmp.editing()?.id).toBe(11);
    expect(q('[role=alertdialog] .review-error').textContent).toContain(msg);
  });

  it('404 on save closes the modal, shows "La función ya no existe." and refreshes the list', () => {
    const err = new HttpErrorResponse({ status: 404 });
    const { cmp, fs, fixture, edit, review, q, el } = setup({ updateFunction: vi.fn(() => throwError(() => err)) });
    edit();
    cmp.onPrice('4200');
    review();
    cmp.confirmed.set(true);
    cmp.publish();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(q('.alert-error').textContent).toContain('La función ya no existe.');
    expect(cmp.editing()).toBeNull();
    expect(fs.getAllFunctions).toHaveBeenCalledTimes(2);
  });

  it('Volver a editar keeps values and invalidates the review', () => {
    const { cmp, edit, review } = setup();
    edit();
    cmp.onPrice('4200');
    review();
    cmp.confirmed.set(true);
    cmp.backToEdit();
    expect(cmp.price()).toBe(4200);
    expect(cmp.check()).toBeNull();
    expect(cmp.confirmed()).toBe(false);
    expect(cmp.editing()?.id).toBe(11);
  });

  it('switching between create and edit does not leak values', () => {
    const { cmp, fixture, edit, q } = setup();
    cmp.openForm();
    cmp.onMovie('2'); cmp.onRoom('6'); cmp.onStart('2099-01-01T10:00'); cmp.onPrice('999');
    fixture.detectChanges();
    edit(); // edit button is outside the form; create form was open
    expect(cmp.editing()?.id).toBe(11);
    expect(cmp.movieId()).toBe(1);
    expect(cmp.price()).toBe(3500);
    cmp.openForm();
    fixture.detectChanges();
    expect(cmp.editing()).toBeNull();
    expect(cmp.movieId()).toBeNull();
    expect(cmp.price()).toBeNull();
    expect(q('.card-title').textContent).toContain('Nueva función');
    cmp.review();
    expect(cmp.step()).toBe('form');
  });

  it('create flow check does not send functionId and keeps its texts', () => {
    const { cmp, fs, fixture, el } = setup();
    cmp.openForm();
    cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('4200');
    cmp.review();
    fixture.detectChanges();
    expect(fs.checkFunction).toHaveBeenCalledWith({ movieId: 1, roomId: 5, startTime: '2099-12-20T20:00:00', price: 4200 });
    expect(el.textContent).toContain('Revisá los datos antes de publicar');
    expect(el.textContent).toContain('Confirmar y publicar');
    expect(el.querySelector('.diff')).toBeNull();
  });
});
