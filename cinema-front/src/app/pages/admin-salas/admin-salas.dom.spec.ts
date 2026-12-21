import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminSalasComponent } from './admin-salas';
import { RoomService } from '../../services/room.service';
import { CompactViewport } from '../../shared/viewport/compact-viewport';

const s1 = { id: 1, name: 'Sala 1', totalRows: 8, totalCols: 10 };
const s2 = { id: 2, name: 'Sala 2', totalRows: 5, totalCols: 6 };

describe('AdminSalas DOM', () => {
  it('renders rows, the delete modal with impact and a server error message', () => {
    const msg = 'Error del servidor.';
    const deleteRoom = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500, error: { error: msg } })));
    const getImpact = vi.fn(() => of({ functions: 2, upcomingFunctions: 1, ticketsSold: 3, upcomingTicketsSold: 1 }));
    TestBed.configureTestingModule({
      providers: [{ provide: RoomService, useValue: { getRooms: () => of([s1, s2]), deleteRoom, getImpact } }]
    });
    const fixture = TestBed.createComponent(AdminSalasComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('.room-row')).toHaveLength(2);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();

    el.querySelector<HTMLButtonElement>('.btn-delete')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')!.textContent).toContain('¿Eliminar sala?');
    expect(getImpact).toHaveBeenCalledWith(1);
    const w = el.querySelector('.impact-warning')!;
    expect(w.getAttribute('role')).toBe('alert');
    expect(w.classList.contains('tone-danger')).toBe(true);
    expect(w.textContent).toContain('¡Atención! Esta sala tiene 2 funciones programadas');
    expect(el.querySelector('.delete-question')!.textContent).toContain('¿Querés eliminarla?');
    expect(el.querySelector('.btn-confirm-yes')!.textContent!.trim()).toBe('Sí, eliminar');
    expect(el.querySelector('.btn-confirm-no')!.textContent!.trim()).toBe('Cancelar');

    el.querySelector<HTMLButtonElement>('.btn-confirm-yes')!.click();
    fixture.detectChanges();
    expect(deleteRoom).toHaveBeenCalledWith(1);
    expect(el.querySelector('.alert-error')!.textContent).toContain(msg);
    expect(el.querySelectorAll('.room-row')).toHaveLength(2);
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
  });

  it('puts the form buttons in the shared .form-actions container (create and edit)', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: RoomService, useValue: { getRooms: () => of([s1]) } }]
    });
    const fixture = TestBed.createComponent(AdminSalasComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('.btn-new')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('form .form-actions > button')).toHaveLength(2);
    el.querySelector<HTMLButtonElement>('.btn-cancel-form')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    const buttons = Array.from(el.querySelectorAll('form .form-actions > button')).map(b => b.textContent!.trim());
    expect(buttons).toEqual(['Guardar cambios', 'Cancelar edición']);
  });
});

describe('AdminSalas responsive table', () => {
  const impact = { functions: 2, upcomingFunctions: 1, ticketsSold: 3, upcomingTicketsSold: 1 };

  function mount(compact?: boolean) {
    const providers: unknown[] = [{
      provide: RoomService,
      useValue: { getRooms: () => of([s1, s2]), deleteRoom: vi.fn(), getImpact: vi.fn(() => of(impact)) }
    }];
    if (compact !== undefined) providers.push({ provide: CompactViewport, useValue: { compact: () => compact } });
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(AdminSalasComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const menuItems = (row: Element) => Array.from(row.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));

  it('marks only the "Filas x columnas" column as secondary', () => {
    const { el } = mount();
    const heads = Array.from(el.querySelectorAll('th'));
    expect(heads.map(h => h.classList.contains('col-secondary'))).toEqual([false, true, false, false]);
    for (const row of Array.from(el.querySelectorAll('.room-row'))) {
      const cells = Array.from(row.querySelectorAll('td'));
      expect(cells.map(c => c.classList.contains('col-secondary'))).toEqual([false, true, false, false]);
    }
  });

  it('keeps the Editar / Eliminar buttons and no menu when not compact', () => {
    const { el } = mount();
    expect(el.querySelectorAll('.btn-edit')).toHaveLength(2);
    expect(el.querySelectorAll('.btn-delete')).toHaveLength(2);
    expect(el.querySelector('app-row-actions')).toBeNull();
  });

  it('renders a row actions menu instead of buttons when compact', () => {
    const { el } = mount(true);
    const rows = Array.from(el.querySelectorAll('.room-row'));
    expect(el.querySelectorAll('.btn-edit, .btn-delete')).toHaveLength(0);
    expect(el.querySelectorAll('app-row-actions')).toHaveLength(2);
    expect(rows[0].querySelector('.row-actions-trigger')!.getAttribute('aria-label')).toBe('Acciones de Sala 1');
    expect(menuItems(rows[0]).map(b => b.textContent!.trim())).toEqual(['Editar', 'Eliminar']);
    expect(menuItems(rows[0]).map(b => b.disabled)).toEqual([false, false]);
  });

  it('opens the edit form for the chosen room from the menu', () => {
    const { fixture, el } = mount(true);
    menuItems(el.querySelectorAll('.room-row')[1])[0].click();
    fixture.detectChanges();
    expect(el.querySelector('.card-title')!.textContent).toContain('Editar sala «Sala 2»');
    expect((el.querySelector('#room-name') as HTMLInputElement).value).toBe('Sala 2');
  });

  it('opens the delete confirmation with the impact from the menu', () => {
    const { fixture, el } = mount(true);
    menuItems(el.querySelectorAll('.room-row')[0])[1].click();
    fixture.detectChanges();
    expect(el.querySelector('[role=alertdialog]')!.textContent).toContain('¿Eliminar sala?');
    expect(el.querySelector('.delete-item')!.textContent).toContain('Sala 1');
    expect(el.querySelector('.impact-warning')!.textContent).toContain('¡Atención! Esta sala tiene 2 funciones programadas');
  });

  it('disables the menu items while a deletion is in progress', () => {
    const { fixture, el } = mount(true);
    fixture.componentInstance.deletingId.set(1);
    fixture.detectChanges();
    expect(menuItems(el.querySelectorAll('.room-row')[0]).map(b => b.disabled)).toEqual([true, true]);
  });
});
