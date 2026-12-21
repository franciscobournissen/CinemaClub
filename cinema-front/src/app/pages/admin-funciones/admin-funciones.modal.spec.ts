import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { AdminFuncionesComponent } from './admin-funciones';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';
import { NOW } from '../../utils/function-time';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción'], classification: 'ATP' };
const room2 = { id: 5, name: 'Sala 2', totalRows: 10, totalCols: 12 };
const upcoming = { id: 11, movie: dune, room: room2, startTime: '2099-12-20T20:30:00', price: 3500 };

function setup(fn: Record<string, unknown> = {}) {
  const fs = {
    getAllFunctions: vi.fn(() => of([upcoming])),
    checkFunction: vi.fn(() => of({ endTime: '2099-12-20T23:05:00', errors: [], ticketsSold: 2 })),
    createFunction: vi.fn(() => of(upcoming)),
    updateFunction: vi.fn(() => of(upcoming)),
    getImpact: vi.fn(() => of({ ticketsSold: 0, started: false })),
    deleteFunction: vi.fn(() => of(upcoming)),
    ...fn
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: FunctionService, useValue: fs },
      { provide: MovieService, useValue: { getMovies: () => of([dune]) } },
      { provide: RoomService, useValue: { getRooms: () => of([room2]) } },
      { provide: NOW, useValue: () => new Date('2030-01-01T09:00:00') }
    ]
  });
  const fixture = TestBed.createComponent(AdminFuncionesComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const cmp = fixture.componentInstance;
  const el = fixture.nativeElement as HTMLElement;
  const modal = () => el.querySelector('[role=alertdialog]') as HTMLElement | null;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const escape = () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
  };
  const startEdit = () => { q<HTMLButtonElement>('.btn-edit').click(); fixture.detectChanges(); };
  const fillCreate = () => {
    cmp.openForm();
    cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('4200');
    fixture.detectChanges();
  };
  const review = async () => {
    q<HTMLButtonElement>('.btn-review').focus();
    q<HTMLButtonElement>('.btn-review').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { fixture, cmp, fs, el, q, modal, escape, startEdit, fillCreate, review };
}

describe('AdminFunciones review modal', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.body.classList.remove('modal-open');
    document.body.innerHTML = '';
  });

  it('create: opens a modal over the visible form, focusing the checkbox', async () => {
    const { el, fs, modal, fillCreate, review } = setup();
    fillCreate();
    expect(modal()).toBeNull();
    await review();
    expect(modal()!.querySelector('.dialog-title')!.textContent).toContain('Revisá los datos antes de publicar');
    expect(modal()!.querySelector('.summary')!.textContent).toContain('Dune');
    expect(modal()!.querySelector('.publish-notice')).not.toBeNull();
    expect(modal()!.querySelector('.btn-publish')!.textContent!.trim()).toBe('Confirmar y publicar');
    expect(el.querySelector('#function-form-panel form')).not.toBeNull();
    expect(document.activeElement).toBe(modal()!.querySelector('input[type=checkbox]'));
    expect(fs.createFunction).not.toHaveBeenCalled();
  });

  it('edit: renders diff, sold and price notes inside the modal', async () => {
    const { cmp, modal, startEdit, review, fixture } = setup();
    startEdit();
    cmp.onPrice('4000');
    fixture.detectChanges();
    await review();
    const m = modal()!;
    expect(m.querySelector('.dialog-title')!.textContent).toContain('Revisá los cambios antes de guardar');
    expect(m.querySelector('.diff-price')!.textContent!.replace(/\s+/g, ' ')).toContain('→');
    expect(m.querySelector('.sold-note')!.textContent).toContain('2 entradas vendidas');
    expect(m.querySelector('.price-note')!.textContent).toContain('El nuevo precio vale solo');
    expect(m.querySelector('.btn-publish')!.textContent!.trim()).toBe('Confirmar y guardar cambios');
  });

  it('edit without changes shows the notice and blocks confirming; focus goes to Volver a editar', async () => {
    const { modal, startEdit, review } = setup();
    startEdit();
    await review();
    expect(modal()!.querySelector('.no-changes')!.textContent).toContain('No hay cambios para guardar.');
    expect(modal()!.querySelector('input[type=checkbox]')).toBeNull();
    expect((modal()!.querySelector('.btn-publish') as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(modal()!.querySelector('.btn-back'));
  });

  it('backend errors are listed inside the modal and block confirming', async () => {
    const { modal, fillCreate, review, fs } = setup({
      checkFunction: vi.fn(() => of({ endTime: '2099-12-20T23:05:00', errors: ['La sala está ocupada.'], ticketsSold: 0 }))
    });
    fillCreate();
    await review();
    expect(modal()!.querySelector('.check-errors')!.textContent).toContain('La sala está ocupada.');
    expect((modal()!.querySelector('.btn-publish') as HTMLButtonElement).disabled).toBe(true);
    expect(fs.createFunction).not.toHaveBeenCalled();
  });

  it('Volver a editar closes the modal, keeps values, invalidates the check and returns focus to Revisar', async () => {
    const { cmp, modal, q, fixture, fillCreate, review } = setup();
    fillCreate();
    await review();
    q<HTMLButtonElement>('.btn-back').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(modal()).toBeNull();
    expect(cmp.price()).toBe(4200);
    expect(cmp.check()).toBeNull();
    expect(q('#function-form-panel form')).not.toBeNull();
    expect(document.activeElement).toBe(q('.btn-review'));
  });

  it('Escape does the same as Volver a editar', async () => {
    const { cmp, modal, escape, fillCreate, review, fs } = setup();
    fillCreate();
    await review();
    escape();
    expect(modal()).toBeNull();
    expect(cmp.movieId()).toBe(1);
    expect(cmp.price()).toBe(4200);
    expect(fs.createFunction).not.toHaveBeenCalled();
  });

  it('confirm is disabled until the checkbox is ticked, then creates once and closes everything', async () => {
    const { cmp, el, modal, q, fixture, fillCreate, review, fs } = setup();
    fillCreate();
    await review();
    const publish = () => modal()!.querySelector('.btn-publish') as HTMLButtonElement;
    expect(publish().disabled).toBe(true);
    q<HTMLInputElement>('.confirm-check input').click();
    fixture.detectChanges();
    expect(publish().disabled).toBe(false);
    publish().click();
    fixture.detectChanges();
    expect(fs.createFunction).toHaveBeenCalledTimes(1);
    expect(modal()).toBeNull();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('.alert-success')!.textContent).toContain('Función publicada.');
    expect(cmp.step()).toBe('form');
  });

  it('confirm stays disabled while saving and the dialog ignores Escape', async () => {
    const pending = new Subject<unknown>();
    const { cmp, modal, escape, q, fixture, fillCreate, review, fs } = setup({ createFunction: vi.fn(() => pending) });
    fillCreate();
    await review();
    q<HTMLInputElement>('.confirm-check input').click();
    fixture.detectChanges();
    modal()!.querySelector<HTMLButtonElement>('.btn-publish')!.click();
    fixture.detectChanges();
    expect(cmp.publishing()).toBe(true);
    expect((modal()!.querySelector('.btn-publish') as HTMLButtonElement).disabled).toBe(true);
    escape();
    expect(modal()).not.toBeNull();
    modal()!.querySelector<HTMLButtonElement>('.btn-publish')!.click();
    expect(fs.createFunction).toHaveBeenCalledTimes(1);
  });

  it('a save error is shown inside the modal and keeps the data', async () => {
    const msg = 'Sala ocupada.';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
    const { cmp, modal, q, fixture, fillCreate, review } = setup({ createFunction: vi.fn(() => throwError(() => err)) });
    fillCreate();
    await review();
    q<HTMLInputElement>('.confirm-check input').click();
    fixture.detectChanges();
    modal()!.querySelector<HTMLButtonElement>('.btn-publish')!.click();
    fixture.detectChanges();
    expect(modal()!.querySelector('.review-error')!.textContent).toContain(msg);
    expect(cmp.price()).toBe(4200);
  });

  it('editing the form after a check invalidates the review', async () => {
    const { cmp, modal, fixture, fillCreate, review, fs } = setup();
    fillCreate();
    await review();
    cmp.confirmed.set(true);
    cmp.onPrice('5000');
    fixture.detectChanges();
    expect(modal()).toBeNull();
    expect(cmp.check()).toBeNull();
    expect(cmp.confirmed()).toBe(false);
    cmp.publish();
    expect(fs.createFunction).not.toHaveBeenCalled();
  });
});

describe('AdminFunciones delete modal', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.body.classList.remove('modal-open');
    document.body.innerHTML = '';
  });

  it('focuses Cancelar and disables both buttons while the request is in flight', async () => {
    const pending = new Subject<unknown>();
    const { modal, q, fixture, fs } = setup({ deleteFunction: vi.fn(() => pending) });
    q<HTMLButtonElement>('.btn-delete').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(modal()!.querySelector('.btn-confirm-no'));
    modal()!.querySelector<HTMLButtonElement>('.btn-confirm-yes')!.click();
    fixture.detectChanges();
    expect((modal()!.querySelector('.btn-confirm-yes') as HTMLButtonElement).disabled).toBe(true);
    expect((modal()!.querySelector('.btn-confirm-no') as HTMLButtonElement).disabled).toBe(true);
    expect(fs.deleteFunction).toHaveBeenCalledTimes(1);
  });

  describe('impact', () => {
    const openDelete = async (fn: Record<string, unknown> = {}) => {
      const s = setup(fn);
      s.q<HTMLButtonElement>('.btn-delete').click();
      s.fixture.detectChanges();
      await s.fixture.whenStable();
      s.fixture.detectChanges();
      return s;
    };
    const yes = (m: HTMLElement) => m.querySelector('.btn-confirm-yes') as HTMLButtonElement;
    const text = (m: HTMLElement) => m.textContent!.replace(/\s+/g, ' ');

    it('loading: opens immediately, shows the checking text and disables confirm', () => {
      const pending = new Subject<unknown>();
      const { q, fixture, modal, fs } = setup({ getImpact: vi.fn(() => pending) });
      q<HTMLButtonElement>('.btn-delete').click();
      fixture.detectChanges();
      expect(fs.getImpact).toHaveBeenCalledWith(11);
      expect(text(modal()!)).toContain('Verificando entradas vendidas…');
      expect(yes(modal()!).disabled).toBe(true);
      yes(modal()!).click();
      expect(fs.deleteFunction).not.toHaveBeenCalled();
    });

    it('0 tickets: plain body, no warning', async () => {
      const { modal } = await openDelete();
      expect(text(modal()!)).toContain('Esta acción no se puede deshacer.');
      expect(modal()!.querySelector('.dialog-warnings')).toBeNull();
      expect(yes(modal()!).disabled).toBe(false);
    });

    it('N tickets on an upcoming function: warning, upcoming line, question', async () => {
      const { modal } = await openDelete({ getImpact: vi.fn(() => of({ ticketsSold: 3, started: false })) });
      const w = modal()!.querySelector('.dialog-warnings')!;
      expect(w.getAttribute('role')).toBe('alert');
      const t = text(w as HTMLElement);
      expect(t).toContain('¡Atención! Esta función tiene 3 entradas vendidas.');
      expect(t).toContain('Si la eliminás, esas entradas también se eliminarán y los clientes las perderán de «Mis tickets».');
      expect(t).toContain('La función todavía no empezó: los clientes ya pagaron estas entradas.');
      expect(t).not.toContain('ya finalizó');
      expect(text(modal()!)).toContain('¿Querés eliminarla?');
      expect(modal()!.querySelector('.dialog-title')!.textContent).toContain('¿Eliminar función?');
      expect(document.activeElement).toBe(modal()!.querySelector('.btn-confirm-no'));
    });

    it('tickets on a function that already started: no warning (nothing left to protect), plain body', async () => {
      const { modal, yes: yesBtn } = await openDelete({ getImpact: vi.fn(() => of({ ticketsSold: 5, started: true })) }).then(r => ({ ...r, yes }));
      const t = text(modal()!);
      expect(modal()!.querySelector('.dialog-warnings')).toBeNull();
      expect(t).not.toContain('¡Atención!');
      expect(t).not.toContain('Mis tickets');
      expect(t).not.toContain('ya finalizó');
      expect(t).toContain('Esta acción no se puede deshacer.');
      expect(yesBtn(modal()!).disabled).toBe(false);
    });

    it('the warning stays for an upcoming function with tickets (clients already paid)', async () => {
      const { modal } = await openDelete({ getImpact: vi.fn(() => of({ ticketsSold: 1, started: false })) });
      expect(modal()!.querySelector('.dialog-warnings')).not.toBeNull();
      expect(text(modal()!)).toContain('Esta función tiene 1 entrada vendida.');
    });

    it('confirm deletes once and reports the ticket count', async () => {
      const { modal, fixture, fs, el } = await openDelete({ getImpact: vi.fn(() => of({ ticketsSold: 4, started: true })) });
      yes(modal()!).click();
      fixture.detectChanges();
      expect(fs.deleteFunction).toHaveBeenCalledTimes(1);
      expect(modal()).toBeNull();
      expect(el.querySelector('.alert-success')!.textContent).toContain('Función eliminada junto con 4 entradas vendidas.');
    });

    it('confirm with 0 tickets says "Función eliminada."', async () => {
      const { modal, fixture, el } = await openDelete();
      yes(modal()!).click();
      fixture.detectChanges();
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Función eliminada.');
    });

    it('Cancelar and Escape call nothing', async () => {
      const { modal, q, fixture, escape, fs } = await openDelete({ getImpact: vi.fn(() => of({ ticketsSold: 2, started: false })) });
      q<HTMLButtonElement>('.btn-confirm-no').click();
      fixture.detectChanges();
      expect(modal()).toBeNull();
      q<HTMLButtonElement>('.btn-delete').click();
      fixture.detectChanges();
      await fixture.whenStable();
      escape();
      expect(modal()).toBeNull();
      expect(fs.deleteFunction).not.toHaveBeenCalled();
    });

    it('impact failure shows the fallback and still allows deleting', async () => {
      const { modal, fixture, fs } = await openDelete({ getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))) });
      expect(text(modal()!)).toContain('No pudimos verificar si tiene entradas vendidas. Si continuás, se eliminarán también las entradas que tenga.');
      expect(yes(modal()!).disabled).toBe(false);
      yes(modal()!).click();
      fixture.detectChanges();
      expect(fs.deleteFunction).toHaveBeenCalledTimes(1);
    });

    it('impact 404 closes the modal, removes the row and shows the message', async () => {
      const { modal, el, fs } = await openDelete({ getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))) });
      expect(modal()).toBeNull();
      expect(el.querySelectorAll('.function-row')).toHaveLength(0);
      expect(el.querySelector('.alert-error')!.textContent).toContain('La función ya no existe.');
      expect(fs.deleteFunction).not.toHaveBeenCalled();
    });
  });
});
