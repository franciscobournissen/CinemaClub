import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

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
    expect(svc.createRoom).toHaveBeenCalledWith({ name: 'Sala 3', totalRows: 4, totalCols: 5 });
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
    expect(svc.updateRoom).toHaveBeenCalledWith(1, { name: 'Sala Uno', totalRows: 9, totalCols: 10 });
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
    expect(el.textContent).toContain('¿Eliminar?');
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(svc.deleteRoom).toHaveBeenCalledWith(1);
    expect(rows(el)).toHaveLength(1);
    expect(rows(el)[0]).toContain('Sala 2');
  });

  it('can cancel the delete confirmation', () => {
    const { el, svc, fixture } = setup();
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-no');
    fixture.detectChanges();
    expect(el.textContent).not.toContain('¿Eliminar?');
    expect(svc.deleteRoom).not.toHaveBeenCalled();
  });

  it('delete 409 keeps the row and shows the message', () => {
    const msg = 'No se puede eliminar «Sala 1»: tiene 3 funciones programadas. Eliminá o reprogramá sus funciones primero.';
    const err = new HttpErrorResponse({ status: 409, error: { error: msg } });
    const { el, fixture } = setup({ deleteRoom: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-delete');
    fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    fixture.detectChanges();
    expect(rows(el)).toHaveLength(2);
    expect(el.querySelector('.alert-error')?.textContent).toContain(msg);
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
});
