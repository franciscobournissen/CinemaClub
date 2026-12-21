import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AdminFuncionesComponent } from './admin-funciones';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';
import { CompactViewport } from '../../shared/viewport/compact-viewport';
import { NOW } from '../../utils/function-time';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genres: ['Ciencia ficción'], classification: 'ATP' };
const room = { id: 5, name: 'Sala 2', totalRows: 10, totalCols: 12 };
const past = { id: 10, movie: dune, room, startTime: '2020-01-01T20:00:00', price: 3000 };
const upcoming = { id: 11, movie: dune, room, startTime: '2099-12-20T20:30:00', price: 3500 };

function setup(compact?: boolean) {
  const fs = {
    getAllFunctions: vi.fn(() => of([past, upcoming])),
    getImpact: vi.fn(() => of({ ticketsSold: 0, started: false })),
    deleteFunction: vi.fn(() => of(upcoming))
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: FunctionService, useValue: fs },
      { provide: MovieService, useValue: { getMovies: () => of([dune]) } },
      { provide: RoomService, useValue: { getRooms: () => of([room]) } },
      { provide: NOW, useValue: () => new Date('2030-01-01T09:00:00') },
      ...(compact === undefined ? [] : [{ provide: CompactViewport, useValue: { compact: () => compact } }])
    ]
  });
  const fixture = TestBed.createComponent(AdminFuncionesComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el.querySelectorAll<HTMLElement>('.function-row'));
  const menuItems = (row: HTMLElement) => {
    row.querySelector<HTMLButtonElement>('.row-actions-trigger')!.click();
    fixture.detectChanges();
    return Array.from(row.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
  };
  return { fixture, cmp: fixture.componentInstance, fs, el, rows, menuItems };
}

describe('AdminFunciones phone layout', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.body.classList.remove('modal-open');
    document.body.innerHTML = '';
  });

  it('marks only Sala and Precio columns as secondary (headers and cells)', () => {
    const { el, rows } = setup();
    const ths = Array.from(el.querySelectorAll('th'));
    expect(ths.map(t => t.classList.contains('col-secondary'))).toEqual([false, true, false, true, false]);
    expect(ths.map(t => t.textContent!.trim())).toEqual(['Película', 'Sala', 'Fecha y hora', 'Precio', '']);
    for (const row of rows()) {
      const tds = Array.from(row.querySelectorAll('td'));
      expect(tds.map(t => t.classList.contains('col-secondary'))).toEqual([false, true, false, true, false]);
    }
  });

  it('desktop (default): keeps the Editar/Eliminar buttons and renders no row actions menu', () => {
    const { el, rows } = setup();
    expect(el.querySelector('app-row-actions')).toBeNull();
    expect(rows()[0].querySelector('.btn-edit')).toBeNull();
    expect(rows()[0].querySelector('.btn-delete')).not.toBeNull();
    expect(rows()[1].querySelector('.btn-edit')).not.toBeNull();
    expect(rows()[1].querySelector('.btn-delete')).not.toBeNull();
  });

  it('phone: each row renders a row actions menu and no desktop buttons', () => {
    const { el, rows } = setup(true);
    expect(el.querySelectorAll('app-row-actions')).toHaveLength(2);
    expect(el.querySelector('.btn-edit')).toBeNull();
    expect(el.querySelector('.btn-delete')).toBeNull();
    expect(rows()[1].querySelector('.row-actions-trigger')!.getAttribute('aria-label')).toBe('Acciones de la función de Dune');
  });

  it('phone: menu items mirror the desktop buttons (no Editar for past functions)', () => {
    const { rows, menuItems } = setup(true);
    expect(menuItems(rows()[0]).map(i => i.textContent!.trim())).toEqual(['Eliminar']);
    const items = menuItems(rows()[1]);
    expect(items.map(i => i.textContent!.trim())).toEqual(['Editar', 'Eliminar']);
    expect(items.every(i => !i.disabled)).toBe(true);
    expect(items[1].classList.contains('danger')).toBe(true);
  });

  it('phone: disables the items like the desktop buttons while a delete is in progress', () => {
    const { fixture, cmp, rows, menuItems } = setup(true);
    cmp.deletingId.set(11);
    fixture.detectChanges();
    expect(menuItems(rows()[1]).map(i => i.disabled)).toEqual([true, true]);
  });

  it('phone: choosing Editar opens the edit form for that function', () => {
    const { fixture, cmp, el, rows, menuItems } = setup(true);
    menuItems(rows()[1])[0].click();
    fixture.detectChanges();
    expect(cmp.editing()?.id).toBe(11);
    expect(el.querySelector('.card-title')!.textContent).toContain('Editar función');
  });

  it('phone: choosing Eliminar opens the delete confirmation for that function', () => {
    const { fixture, cmp, fs, el, rows, menuItems } = setup(true);
    menuItems(rows()[1])[1].click();
    fixture.detectChanges();
    expect(cmp.deleteTarget()?.id).toBe(11);
    expect(fs.getImpact).toHaveBeenCalledWith(11);
    expect(el.querySelector('[role=alertdialog] .dialog-title')!.textContent).toContain('¿Eliminar función?');
    expect(fs.deleteFunction).not.toHaveBeenCalled();
  });
});
