import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminSalasComponent } from './admin-salas';
import { RoomService } from '../../services/room.service';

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
