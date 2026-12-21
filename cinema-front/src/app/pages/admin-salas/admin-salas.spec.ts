import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { AdminSalasComponent } from './admin-salas';
import { RoomService } from '../../services/room.service';

const s1 = { id: 1, name: 'Sala 1', totalRows: 8, totalCols: 10 };
const s2 = { id: 2, name: 'Sala 2', totalRows: 5, totalCols: 6 };

function setup(overrides: Record<string, unknown> = {}, open = true) {
  const svc = {
    getRooms: vi.fn(() => of([s1, s2])),
    createRoom: vi.fn(),
    updateRoom: vi.fn(),
    deleteRoom: vi.fn(),
    getImpact: vi.fn(() => of({ functions: 0, upcomingFunctions: 0, ticketsSold: 0, upcomingTicketsSold: 0 })),
    ...overrides
  };
  TestBed.configureTestingModule({ providers: [{ provide: RoomService, useValue: svc }] });
  const fixture = TestBed.createComponent(AdminSalasComponent);
  fixture.detectChanges();
  if (open) { fixture.componentInstance.openForm(); fixture.detectChanges(); }
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, cmp: fixture.componentInstance, svc, el };
}

const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.room-row')).map(r => r.textContent);
const click = (el: HTMLElement, sel: string) => (el.querySelector(sel) as HTMLButtonElement).click();

describe('AdminSalasComponent', () => {
  it('lists rooms with size and capacity', () => {
    const { el } = setup();
    expect(rows(el)).toHaveLength(2);
    expect(rows(el)[0]).toContain('Sala 1');
    expect(rows(el)[0]).toContain('8 x 10');
    expect(rows(el)[0]).toContain('80 butacas');
  });

  it('shows the empty state', () => {
    expect(setup({ getRooms: () => of([]) }).el.textContent).toContain('Todavía no hay salas.');
  });

  it('shows a load error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { el } = setup({ getRooms: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    expect(el.textContent).toContain('No pudimos cargar las salas.');
  });

  it('cannot submit an invalid form (each limit)', () => {
    const { cmp, svc, fixture, el } = setup();
    const btn = el.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    const cases: [string, number | null, number | null][] = [
      ['', 5, 5], ['   ', 5, 5], ['x'.repeat(51), 5, 5],
      ['A', 0, 5], ['A', 31, 5], ['A', 5, 0], ['A', 5, 41], ['A', 2.5, 5], ['A', null, 5], ['A', 5, null]
    ];
    for (const [n, r, c] of cases) {
      cmp.name.set(n); cmp.rows.set(r); cmp.cols.set(c);
      fixture.detectChanges();
      expect(btn.disabled).toBe(true);
      cmp.save();
    }
    expect(svc.createRoom).not.toHaveBeenCalled();
    cmp.name.set('x'.repeat(50)); cmp.rows.set(30); cmp.cols.set(40);
    fixture.detectChanges();
    expect(btn.disabled).toBe(false);
    cmp.rows.set(1); cmp.cols.set(1);
    fixture.detectChanges();
    expect(btn.disabled).toBe(false);
  });

  it('shows a live capacity preview', () => {
    const { cmp, fixture, el } = setup();
    cmp.rows.set(4); cmp.cols.set(5);
    fixture.detectChanges();
    expect(el.querySelector('.capacity-preview')?.textContent).toContain('Capacidad: 20 butacas');
  });

  it('creating appends the room and clears the form', () => {
    const created = { id: 3, name: 'Sala 3', totalRows: 4, totalCols: 5 };
    const { cmp, svc, el, fixture } = setup({ createRoom: vi.fn(() => of(created)) });
    cmp.name.set(' Sala 3 '); cmp.rows.set(4); cmp.cols.set(5);
    cmp.save();
    fixture.detectChanges();
    expect(svc.createRoom).toHaveBeenCalledWith({ name: 'Sala 3', totalRows: 4, totalCols: 5, disabledSeats: [] });
    expect(rows(el)).toHaveLength(3);
    expect(cmp.name()).toBe('');
    expect(cmp.rows()).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Sala creada.');
  });

  it('edit mode loads values, saves with update and replaces the row', () => {
    const updated = { id: 1, name: 'Sala Uno', totalRows: 9, totalCols: 10 };
    const { cmp, svc, el, fixture } = setup({ updateRoom: vi.fn(() => of(updated)) });
    click(el, '.btn-edit');
    fixture.detectChanges();
    expect(el.textContent).toContain('Editar sala «Sala 1»');
    expect(el.textContent).toContain('Guardar cambios');
    expect(cmp.name()).toBe('Sala 1');
    expect(cmp.rows()).toBe(8);
    expect(cmp.cols()).toBe(10);
    cmp.name.set('Sala Uno'); cmp.rows.set(9);
    cmp.save();
    fixture.detectChanges();
    expect(svc.updateRoom).toHaveBeenCalledWith(1, { name: 'Sala Uno', totalRows: 9, totalCols: 10, disabledSeats: [] });
    expect(svc.createRoom).not.toHaveBeenCalled();
    expect(rows(el)).toHaveLength(2);
    expect(rows(el)[0]).toContain('Sala Uno');
    expect(rows(el)[0]).toContain('90 butacas');
    expect(cmp.editing()).toBeNull();
    expect(cmp.name()).toBe('');
    expect(el.querySelector('.alert-success')?.textContent).toContain('Sala actualizada.');
  });

  it('cancel edit restores create mode', () => {
    const { cmp, el, fixture } = setup();
    click(el, '.btn-edit');
    fixture.detectChanges();
    click(el, '.btn-cancel-edit');
    fixture.detectChanges();
    expect(cmp.editing()).toBeNull();
    expect(cmp.name()).toBe('');
    expect(el.textContent).toContain('Nueva sala');
    expect(el.querySelector('.btn-cancel-edit')).toBeNull();
  });

  it('a 409 on save shows the message and keeps the data', () => {
    const msg = 'No se puede reducir «Sala 1» a 5 filas x 6 columnas: hay entradas vendidas en la fila 8 y la columna 10.';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
    const { cmp, el, fixture } = setup({ updateRoom: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-edit');
    cmp.rows.set(5); cmp.cols.set(6);
    cmp.save();
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')?.textContent).toContain(msg);
    expect(cmp.editing()?.id).toBe(1);
    expect(cmp.rows()).toBe(5);
    expect(rows(el)[0]).toContain('8 x 10');
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('removes the row after a successful delete', () => {
    const { el, svc, fixture } = setup({ deleteRoom: vi.fn(() => of(s1)) });
    click(el, '.btn-delete');
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')!.textContent).toContain('¿Eliminar sala?');
    expect(el.querySelector('[role=alertdialog]')!.textContent).toContain('Sala 1');
    expect(el.querySelector('[role=alertdialog]')!.textContent).toContain('Esta acción no se puede deshacer.');
    expect(svc.deleteRoom).not.toHaveBeenCalled();
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(svc.deleteRoom).toHaveBeenCalledTimes(1);
    expect(svc.deleteRoom).toHaveBeenCalledWith(1);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(rows(el)).toHaveLength(1);
    expect(rows(el)[0]).toContain('Sala 2');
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
      expect(svc.deleteRoom).not.toHaveBeenCalled();
    });

    it('closing while loading cancels the in-flight request', () => {
      const pending = new Subject<unknown>();
      const { cmp, fixture } = openDelete({ getImpact: vi.fn(() => pending) });
      expect(pending.observed).toBe(true);
      cmp.cancelDelete();
      fixture.detectChanges();
      expect(pending.observed).toBe(false);
      expect(cmp.impactLoading()).toBe(false);
    });

    it('no functions: plain body, no warning, plain success message', () => {
      const { modal, yes, fixture, el, svc } = openDelete({ deleteRoom: vi.fn(() => of(s1)) });
      expect(txt(modal()!)).toContain('Esta acción no se puede deshacer.');
      expect(modal()!.querySelector('.dialog-warnings')).toBeNull();
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteRoom).toHaveBeenCalledTimes(1);
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Sala eliminada.');
    });

    it('functions without tickets: plural, upcoming and question', () => {
      const { modal } = openDelete({ getImpact: vi.fn(() => of(impact({ functions: 3, upcomingFunctions: 2 }))) });
      const w = modal()!.querySelector('.dialog-warnings')!;
      expect(w.getAttribute('role')).toBe('alert');
      expect(txt(w)).toContain('¡Atención! Esta sala tiene 3 funciones programadas (2 todavía no empezaron).');
      expect(txt(w)).toContain('Si la eliminás, también se eliminarán esas funciones.');
      expect(txt(w)).not.toContain('entradas');
      expect(txt(modal()!)).toContain('¿Querés eliminarla?');
      expect(txt(modal()!)).not.toContain('Esta acción no se puede deshacer.');
    });

    it('one function, none upcoming, one ticket: singular wording', () => {
      const { modal } = openDelete({ getImpact: vi.fn(() => of(impact({ functions: 1, ticketsSold: 1 }))) });
      const t = txt(modal()!.querySelector('.dialog-warnings')!);
      expect(t).toContain('Esta sala tiene 1 función programada.');
      expect(t).not.toContain('todavía no');
      expect(t).toContain('Si la eliminás, también se eliminarán esa función y la entrada vendida; los clientes las perderán de «Mis tickets».');
      expect(t).not.toContain('futuras');
    });

    it('tickets and upcoming tickets: full cascade warning and message', () => {
      const { modal, yes, fixture, el, svc } = openDelete({
        getImpact: vi.fn(() => of(impact({ functions: 2, upcomingFunctions: 1, ticketsSold: 5, upcomingTicketsSold: 2 }))),
        deleteRoom: vi.fn(() => of(s1))
      });
      const t = txt(modal()!.querySelector('.dialog-warnings')!);
      expect(t).toContain('Esta sala tiene 2 funciones programadas (1 todavía no empezó).');
      expect(t).toContain('y las 5 entradas vendidas; los clientes las perderán de «Mis tickets».');
      expect(t).toContain('Hay entradas de funciones futuras (2).');
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteRoom).toHaveBeenCalledTimes(1);
      expect(modal()).toBeNull();
      expect(rows(el)).toHaveLength(1);
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Sala eliminada junto con 2 funciones y 5 entradas vendidas.');
    });

    it('singular success message', () => {
      const { yes, fixture, el } = openDelete({
        getImpact: vi.fn(() => of(impact({ functions: 1, ticketsSold: 1 }))),
        deleteRoom: vi.fn(() => of(s1))
      });
      yes().click();
      fixture.detectChanges();
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Sala eliminada junto con 1 función y 1 entrada vendida.');
    });

    it('functions without tickets: success message mentions only functions', () => {
      const { yes, fixture, el } = openDelete({
        getImpact: vi.fn(() => of(impact({ functions: 2 }))),
        deleteRoom: vi.fn(() => of(s1))
      });
      yes().click();
      fixture.detectChanges();
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Sala eliminada junto con 2 funciones.');
    });

    it('impact failure shows the fallback and still allows deleting', () => {
      const { modal, yes, fixture, svc, el } = openDelete({
        getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))),
        deleteRoom: vi.fn(() => of(s1))
      });
      expect(txt(modal()!)).toContain('No pudimos verificar si tiene funciones asignadas. Si continuás, se eliminarán también sus funciones y las entradas vendidas que tengan.');
      expect(txt(modal()!)).toContain('¿Querés eliminarla?');
      expect(yes().disabled).toBe(false);
      yes().click();
      fixture.detectChanges();
      expect(svc.deleteRoom).toHaveBeenCalledTimes(1);
      expect(el.querySelector('.alert-success')!.textContent!.trim()).toBe('Sala eliminada.');
    });

    it('impact 404 closes the modal, removes the row and shows the message', () => {
      const { modal, el, svc } = openDelete({ getImpact: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))) });
      expect(modal()).toBeNull();
      expect(rows(el)).toHaveLength(1);
      expect(el.querySelector('.alert-error')!.textContent).toContain('La sala ya no existe.');
      expect(svc.deleteRoom).not.toHaveBeenCalled();
    });
  });

  it('Cancelar, Escape and backdrop click do not delete', () => {
    const { el, svc, fixture } = setup();
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-no');
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    click(el, '.btn-delete');
    fixture.detectChanges();
    el.querySelector('[role=alertdialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.dialog-backdrop');
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')).not.toBeNull();
    expect(svc.deleteRoom).not.toHaveBeenCalled();
  });

  it('delete error keeps the row and shows the server message', () => {
    const msg = 'Error del servidor.';
    const err = new HttpErrorResponse({ status: 500, error: { error: msg } });
    const { el, fixture } = setup({ deleteRoom: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('.alert-error')?.textContent).toContain(msg);
  });

  it('delete error without body uses the fallback message', () => {
    const { el, fixture } = setup({ deleteRoom: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))) });
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('.alert-error')?.textContent).toContain('No pudimos eliminar la sala. Intentá de nuevo.');
  });

  it('delete 404 removes the row', () => {
    const err = new HttpErrorResponse({ status: 404 });
    const { el, fixture } = setup({ deleteRoom: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(1);
    expect(el.querySelector('.alert-error')?.textContent).toContain('La sala ya no existe.');
  });

  describe('collapsible form', () => {
    it('is hidden by default and only shows the "Nueva sala" button', () => {
      const { el } = setup({}, false);
      expect(el.querySelector('form')).toBeNull();
      const btn = el.querySelector('.btn-new') as HTMLButtonElement;
      expect(btn.textContent!.trim()).toBe('Nueva sala');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
      expect(btn.getAttribute('aria-controls')).toBe('room-form-panel');
    });

    it('opens on click, hides the button and focuses the first field', () => {
      const { el, fixture } = setup({}, false);
      document.body.appendChild(el);
      (el.querySelector('.btn-new') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
      expect(el.querySelector('h2.card-title')!.textContent).toContain('Nueva sala');
      expect(el.querySelector('.btn-new')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('#room-name'));
      el.remove();
    });

    it('Cancelar closes the form and resets its values', () => {
      const { cmp, el, fixture } = setup();
      cmp.name.set('X'); cmp.rows.set(3); cmp.cols.set(4);
      fixture.detectChanges();
      click(el, '.btn-cancel-form');
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(cmp.name()).toBe('');
      expect(cmp.rows()).toBeNull();
      expect(cmp.cols()).toBeNull();
    });

    it('Editar opens the form in edit mode and focuses the first field', () => {
      const { cmp, el, fixture } = setup({}, false);
      document.body.appendChild(el);
      expect(el.querySelector('form')).toBeNull();
      click(el, '.btn-edit');
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
      expect(el.querySelector('h2.card-title')!.textContent).toContain('Editar sala «Sala 1»');
      expect(cmp.name()).toBe('Sala 1');
      expect(document.activeElement).toBe(el.querySelector('#room-name'));
      el.remove();
    });

    it('Cancelar edición closes the form', () => {
      const { el, fixture } = setup({}, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      click(el, '.btn-cancel-edit');
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
    });

    it('a successful create closes the form and keeps the success message', () => {
      const created = { id: 3, name: 'Sala 3', totalRows: 4, totalCols: 5 };
      const { cmp, el, fixture } = setup({ createRoom: vi.fn(() => of(created)) });
      cmp.name.set('Sala 3'); cmp.rows.set(4); cmp.cols.set(5);
      cmp.save();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Sala creada.');
    });

    it('a successful edit closes the form', () => {
      const updated = { id: 1, name: 'Sala Uno', totalRows: 8, totalCols: 10 };
      const { cmp, el, fixture } = setup({ updateRoom: vi.fn(() => of(updated)) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      cmp.name.set('Sala Uno');
      cmp.save();
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Sala actualizada.');
    });

    it('deleting the room being edited closes the form', () => {
      const { cmp, el, fixture } = setup({ deleteRoom: vi.fn(() => of(null)) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      cmp.confirmDelete(1);
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeNull();
      expect(cmp.editing()).toBeNull();
    });

    it('keeps the form open when saving fails', () => {
      const err = new HttpErrorResponse({ status: 400, error: { error: 'mal' } });
      const { cmp, el, fixture } = setup({ createRoom: vi.fn(() => throwError(() => err)) });
      cmp.name.set('S'); cmp.rows.set(2); cmp.cols.set(2);
      cmp.save();
      fixture.detectChanges();
      expect(el.querySelector('form')).not.toBeNull();
    });
  });

  describe('disabled seats', () => {
    const sd = { id: 5, name: 'Sala D', totalRows: 3, totalCols: 4, disabledSeats: [{ rowNumber: 1, colNumber: 1 }, { rowNumber: 3, colNumber: 4 }] };
    const seatBtns = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.seat-btn'));
    const seat = (el: HTMLElement, r: number, c: number) =>
      el.querySelector<HTMLButtonElement>(`.seat-btn[aria-label^="Fila ${r}, Butaca ${c},"]`)!;
    const capLine = (el: HTMLElement) => el.querySelector('.capacity-preview')!.textContent!.replace(/\s+/g, ' ');

    it('shows no grid until both dimensions are valid', () => {
      const { cmp, fixture, el } = setup();
      expect(seatBtns(el)).toHaveLength(0);
      cmp.rows.set(3);
      fixture.detectChanges();
      expect(seatBtns(el)).toHaveLength(0);
      cmp.cols.set(4);
      fixture.detectChanges();
      expect(seatBtns(el)).toHaveLength(12);
      expect(el.textContent).toContain('Disponible');
      expect(el.textContent).toContain('Fuera de servicio');
    });

    it('toggling a seat updates aria-pressed, label and the capacity line', () => {
      const { cmp, fixture, el } = setup();
      cmp.rows.set(3); cmp.cols.set(4);
      fixture.detectChanges();
      expect(capLine(el)).toContain('Butacas inhabilitadas: 0 · Capacidad: 12 butacas');
      expect(seat(el, 1, 2).getAttribute('aria-pressed')).toBe('false');
      expect(seat(el, 1, 2).getAttribute('aria-label')).toBe('Fila 1, Butaca 2, disponible');
      seat(el, 1, 2).click();
      fixture.detectChanges();
      expect(seat(el, 1, 2).getAttribute('aria-pressed')).toBe('true');
      expect(seat(el, 1, 2).getAttribute('aria-label')).toBe('Fila 1, Butaca 2, fuera de servicio');
      expect(seat(el, 1, 2).type).toBe('button');
      expect(capLine(el)).toContain('Butacas inhabilitadas: 1 · Capacidad: 11 butacas');
      seat(el, 1, 2).click();
      fixture.detectChanges();
      expect(seat(el, 1, 2).getAttribute('aria-pressed')).toBe('false');
      expect(capLine(el)).toContain('Capacidad: 12 butacas');
    });

    it('edit mode preloads the disabled seats', () => {
      const { cmp, fixture, el } = setup({ getRooms: () => of([sd]) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      expect(seatBtns(el)).toHaveLength(12);
      expect(seat(el, 1, 1).getAttribute('aria-pressed')).toBe('true');
      expect(seat(el, 3, 4).getAttribute('aria-pressed')).toBe('true');
      expect(seat(el, 2, 2).getAttribute('aria-pressed')).toBe('false');
      expect(capLine(el)).toContain('Butacas inhabilitadas: 2 · Capacidad: 10 butacas');
      expect(cmp.disabledSeats()).toHaveLength(2);
    });

    it('shrinking only hides out-of-range seats; growing back restores them', () => {
      const { cmp, fixture, el } = setup({ getRooms: () => of([sd]) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      cmp.onRowsInput('2');
      cmp.onColsInput('3');
      fixture.detectChanges();
      expect(seatBtns(el)).toHaveLength(6);
      expect(cmp.disabledSeats()).toEqual([{ rowNumber: 1, colNumber: 1 }]);
      expect(capLine(el)).toContain('Butacas inhabilitadas: 1 · Capacidad: 5 butacas');
      cmp.onRowsInput('3');
      cmp.onColsInput('4');
      fixture.detectChanges();
      expect(seat(el, 3, 4).getAttribute('aria-pressed')).toBe('true');
      expect(capLine(el)).toContain('Butacas inhabilitadas: 2 · Capacidad: 10 butacas');
    });

    it('typing 10 -> 1 -> 10 and 10 -> 1 -> 12 keeps the selection', () => {
      const { cmp, fixture, el } = setup();
      cmp.onRowsInput('10'); cmp.onColsInput('10');
      cmp.toggleSeat(2, 3); cmp.toggleSeat(10, 10); cmp.toggleSeat(1, 1);
      cmp.onRowsInput('1');
      fixture.detectChanges();
      expect(cmp.disabledSeats()).toEqual([{ rowNumber: 1, colNumber: 1 }]);
      expect(capLine(el)).toContain('Butacas inhabilitadas: 1 · Capacidad: 9 butacas');
      cmp.onRowsInput('10');
      expect(cmp.disabledSeats()).toHaveLength(3);
      cmp.onRowsInput('1');
      cmp.onRowsInput('12');
      fixture.detectChanges();
      expect(cmp.disabledSeats()).toHaveLength(3);
      expect(capLine(el)).toContain('Butacas inhabilitadas: 3 · Capacidad: 117 butacas');
    });

    it('toggling while shrunk keeps hidden seats; saving submits only in-range seats', () => {
      const { cmp, fixture, svc } = setup({ createRoom: vi.fn(() => of({ id: 9 })) });
      const createRoom = svc.createRoom;
      cmp.name.set('S');
      cmp.onRowsInput('10'); cmp.onColsInput('10');
      cmp.toggleSeat(2, 3); cmp.toggleSeat(10, 10);
      cmp.onRowsInput('3');
      cmp.toggleSeat(1, 1);
      cmp.onRowsInput('10');
      expect(cmp.disabledSeats()).toHaveLength(3);
      cmp.onRowsInput('3');
      fixture.detectChanges();
      cmp.save();
      expect(createRoom).toHaveBeenCalledTimes(1);
      const body = (createRoom.mock.calls[0] as any[])[0];
      expect(body.disabledSeats).toEqual([{ rowNumber: 2, colNumber: 3 }, { rowNumber: 1, colNumber: 1 }]);
    });

    it('"Limpiar selección" clears every disabled seat', () => {
      const { fixture, el } = setup({ getRooms: () => of([sd]) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      click(el, '.btn-clear-seats');
      fixture.detectChanges();
      expect(el.querySelectorAll('.seat-btn[aria-pressed="true"]')).toHaveLength(0);
      expect(capLine(el)).toContain('Butacas inhabilitadas: 0 · Capacidad: 12 butacas');
    });

    it('cancel and reopen starts with an empty selection', () => {
      const { cmp, fixture, el } = setup({ getRooms: () => of([sd]) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      click(el, '.btn-cancel-edit');
      fixture.detectChanges();
      cmp.openForm();
      cmp.rows.set(3); cmp.cols.set(4);
      fixture.detectChanges();
      expect(cmp.disabledSeats()).toEqual([]);
      expect(el.querySelectorAll('.seat-btn[aria-pressed="true"]')).toHaveLength(0);
    });

    it('create sends the full disabledSeats array', () => {
      const created = { id: 9, name: 'N', totalRows: 2, totalCols: 2, disabledSeats: [{ rowNumber: 2, colNumber: 2 }] };
      const { cmp, svc, fixture, el } = setup({ createRoom: vi.fn(() => of(created)) });
      cmp.name.set('N'); cmp.rows.set(2); cmp.cols.set(2);
      fixture.detectChanges();
      seat(el, 2, 2).click();
      fixture.detectChanges();
      cmp.save();
      fixture.detectChanges();
      expect(svc.createRoom).toHaveBeenCalledWith({ name: 'N', totalRows: 2, totalCols: 2, disabledSeats: [{ rowNumber: 2, colNumber: 2 }] });
      expect(rows(el)[2]).toContain('3 butacas');
      expect(rows(el)[2]).toContain('(1 inhabilitada)');
    });

    it('update sends [] when all were cleared, and the table hints disabled seats', () => {
      const updated = { ...sd, disabledSeats: [] };
      const { svc, fixture, el } = setup({ getRooms: () => of([sd]), updateRoom: vi.fn(() => of(updated)) }, false);
      expect(rows(el)[0]).toContain('10 butacas');
      expect(rows(el)[0]).toContain('(2 inhabilitadas)');
      click(el, '.btn-edit');
      fixture.detectChanges();
      click(el, '.btn-clear-seats');
      fixture.detectChanges();
      (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
      fixture.detectChanges();
      expect(svc.updateRoom).toHaveBeenCalledWith(5, { name: 'Sala D', totalRows: 3, totalCols: 4, disabledSeats: [] });
      expect(rows(el)[0]).toContain('12 butacas');
      expect(rows(el)[0]).not.toContain('inhabilitada');
    });

    it('update replaces the set with the edited one', () => {
      const { svc, fixture, el } = setup({ getRooms: () => of([sd]), updateRoom: vi.fn(() => of(sd)) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      seat(el, 1, 1).click();
      seat(el, 2, 3).click();
      fixture.detectChanges();
      (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
      const body = svc.updateRoom.mock.calls[0][1] as { disabledSeats: unknown[] };
      expect(body.disabledSeats).toHaveLength(2);
      expect(body.disabledSeats).toContainEqual({ rowNumber: 3, colNumber: 4 });
      expect(body.disabledSeats).toContainEqual({ rowNumber: 2, colNumber: 3 });
    });

    it.each([
      [409, 'No se puede inhabilitar la butaca Fila 3 Columna 4: tiene entradas vendidas para funciones futuras.'],
      [400, 'La butaca Fila 9 Columna 9 no existe en la sala (3 filas x 4 columnas).']
    ])('a %i on save shows the message, keeps the form and the selection', (status, msg) => {
      const err = new HttpErrorResponse({ status, error: { error: msg } });
      const { cmp, fixture, el } = setup({ getRooms: () => of([sd]), updateRoom: vi.fn(() => throwError(() => err)) }, false);
      click(el, '.btn-edit');
      fixture.detectChanges();
      cmp.save();
      fixture.detectChanges();
      expect(el.querySelector('.alert-error')!.textContent).toContain(msg);
      expect(el.querySelector('form')).not.toBeNull();
      expect(seat(el, 3, 4).getAttribute('aria-pressed')).toBe('true');
      expect(rows(el)[0]).toContain('(2 inhabilitadas)');
    });
  });
});
