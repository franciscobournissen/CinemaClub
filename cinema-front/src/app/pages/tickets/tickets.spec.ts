import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';

import { TicketsComponent } from './tickets';
import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { OccupiedSeat } from '../../models/ticket.model';
import { NOW } from '../../utils/function-time';

const room = { id: 1, name: 'A', totalRows: 3, totalCols: 3 };
const fn = (id: number) => ({ id, room, movie: { title: 'M' }, startTime: '2030-01-01T10:00:00' });

const NOW_ISO = '2030-01-01T09:00:00';
const pastFn = (id: number) => ({ ...fn(id), startTime: '2029-12-31T20:00:00' });

function setup(opts: { list?: () => unknown[]; functionId?: string } = {}) {
  const list = opts.list ?? (() => [fn(1), fn(2)]);
  const seats = new Map<number, Subject<OccupiedSeat[]>[]>();
  const getOccupiedSeats = vi.fn((id: number) => {
    const s = new Subject<OccupiedSeat[]>();
    seats.set(id, [...(seats.get(id) ?? []), s]);
    return s;
  });
  const buyTicket = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => new Date(NOW_ISO) },
      ...(opts.functionId
        ? [{ provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ functionId: opts.functionId })) } }]
        : []),
      { provide: FunctionService, useValue: { getAllFunctions: () => of(list()), getOccupiedSeats } },
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { getTicketsByUser: () => of([]), buyTicket } }
    ]
  });
  const fixture = TestBed.createComponent(TicketsComponent);
  fixture.detectChanges();
  return { cmp: fixture.componentInstance, fixture, seats, getOccupiedSeats, buyTicket };
}

describe('TicketsComponent occupied seats', () => {
  it('marks backend-occupied seats', () => {
    const { cmp, seats } = setup();
    cmp.selectFunction(1);
    expect(cmp.isOccupied(1, 2)).toBe(false);
    seats.get(1)![0].next([{ rowNumber: 1, colNumber: 2 }]);
    expect(cmp.isOccupied(1, 2)).toBe(true);
    expect(cmp.isOccupied(2, 2)).toBe(false);
    expect(cmp.occupiedSeatsError()).toBe(false);
  });

  it('ignores a stale response after switching function', () => {
    const { cmp, seats } = setup();
    cmp.selectFunction(1);
    cmp.selectFunction(2);
    seats.get(1)![0].next([{ rowNumber: 1, colNumber: 1 }]);
    expect(cmp.isOccupied(1, 1)).toBe(false);
    seats.get(2)![0].next([{ rowNumber: 3, colNumber: 3 }]);
    expect(cmp.isOccupied(3, 3)).toBe(true);
    expect(cmp.isOccupied(1, 1)).toBe(false);
  });

  it('re-fetches and clears the selection after a 409', () => {
    const { cmp, seats, getOccupiedSeats, buyTicket } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.selectSeat(2, 2);
    const text = '¡Bloqueado! El asiento Fila 2 Columna 2 ya está ocupado para esta función.';
    buyTicket.mockReturnValue(new Subject().asObservable());
    const err$ = new Subject<never>();
    buyTicket.mockReturnValue(err$);
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 409, error: { error: text, status: 409, timestamp: 't' } }));
    expect(getOccupiedSeats).toHaveBeenCalledTimes(2);
    expect(cmp.selectedSeat()).toBeNull();
    expect(cmp.message()).toEqual({ type: 'error', text });
    seats.get(1)![1].next([{ rowNumber: 2, colNumber: 2 }]);
    expect(cmp.isOccupied(2, 2)).toBe(true);
  });

  it('lists only upcoming functions', () => {
    const { cmp } = setup({ list: () => [pastFn(1), fn(2), { ...fn(3), startTime: NOW_ISO }] });
    expect(cmp.functions().map(f => f.id)).toEqual([2]);
  });

  it('preselects an upcoming functionId without notice', () => {
    const { cmp } = setup({ functionId: '2' });
    expect(cmp.selectedFunctionId()).toBe(2);
    expect(cmp.unavailableNotice()).toBe(false);
  });

  it('does not preselect a past functionId and shows a notice', () => {
    const { cmp, fixture, getOccupiedSeats } = setup({ list: () => [pastFn(1), fn(2)], functionId: '1' });
    fixture.detectChanges();
    expect(cmp.selectedFunctionId()).toBeNull();
    expect(cmp.unavailableNotice()).toBe(true);
    expect(getOccupiedSeats).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Esa función ya comenzó o no está disponible. Elegí otra.');
  });

  it('handles a "ya comenzó" 409: shows the message and drops the function', () => {
    let current = [fn(1), fn(2)];
    const { cmp, seats, getOccupiedSeats, buyTicket } = setup({ list: () => current });
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.selectSeat(1, 1);
    const text = 'La función de «M» ya comenzó (01/01 10:00); no se pueden comprar entradas.';
    const err$ = new Subject<never>();
    buyTicket.mockReturnValue(err$);
    current = [fn(2)];
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 409, error: { error: text, status: 409, timestamp: 't' } }));
    expect(cmp.message()).toEqual({ type: 'error', text });
    expect(cmp.functions().map(f => f.id)).toEqual([2]);
    expect(cmp.selectedFunctionId()).toBeNull();
    expect(cmp.selectedSeat()).toBeNull();
    expect(getOccupiedSeats).toHaveBeenCalledTimes(1);
  });

  it('shows the backend message on 400', () => {
    const { cmp, seats, buyTicket } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.selectSeat(1, 1);
    const err$ = new Subject<never>();
    buyTicket.mockReturnValue(err$);
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 400, error: { error: 'No existe', status: 400, timestamp: 't' } }));
    expect(cmp.message()).toEqual({ type: 'error', text: 'No existe' });
  });

  it('shows a notice when loading fails and keeps the grid usable', () => {
    const { cmp, seats } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    cmp.selectFunction(1);
    seats.get(1)![0].error(new HttpErrorResponse({ status: 500 }));
    expect(cmp.occupiedSeatsError()).toBe(true);
    cmp.selectSeat(1, 1);
    expect(cmp.isSelected(1, 1)).toBe(true);
  });

  it('applies only the latest request on A -> B -> A with out-of-order responses', () => {
    const { cmp, seats } = setup();
    cmp.selectFunction(1);
    cmp.selectFunction(2);
    cmp.selectFunction(1);
    // la segunda petición de A responde primero; las viejas llegan tarde
    seats.get(1)![1].next([{ rowNumber: 2, colNumber: 2 }]);
    seats.get(2)![0].next([{ rowNumber: 3, colNumber: 3 }]);
    seats.get(1)![0].next([{ rowNumber: 1, colNumber: 1 }]);
    expect(cmp.isOccupied(2, 2)).toBe(true);
    expect(cmp.isOccupied(1, 1)).toBe(false);
    expect(cmp.isOccupied(3, 3)).toBe(false);
  });

  it('ignores an older A response arriving after the newer A one', () => {
    const { cmp, seats } = setup();
    cmp.selectFunction(1);
    cmp.selectFunction(2);
    cmp.selectFunction(1);
    seats.get(1)![0].next([{ rowNumber: 1, colNumber: 1 }]);
    expect(cmp.isOccupied(1, 1)).toBe(false);
  });

  it('confirmPurchase is a no-op while a purchase is in flight', () => {
    const { cmp, seats, buyTicket } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.selectSeat(1, 1);
    buyTicket.mockReturnValue(new Subject());
    cmp.confirmPurchase();
    cmp.confirmPurchase();
    expect(cmp.buying()).toBe(true);
    expect(buyTicket).toHaveBeenCalledTimes(1);
  });

  it('stops reacting to query params after destroy', () => {
    const params = new Subject<ReturnType<typeof convertToParamMap>>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: NOW, useValue: () => new Date(NOW_ISO) },
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: FunctionService, useValue: { getAllFunctions: () => of([fn(1)]), getOccupiedSeats: () => new Subject() } },
        { provide: AuthService, useValue: { user: () => null } },
        { provide: TicketService, useValue: { getTicketsByUser: () => of([]), buyTicket: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(TicketsComponent);
    fixture.detectChanges();
    expect(params.observed).toBe(true);
    fixture.destroy();
    expect(params.observed).toBe(false);
  });
});

describe('TicketsComponent DOM', () => {
  const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button.seat'));

  it('renders one button per seat and disables backend-occupied ones', () => {
    const { cmp, fixture, seats } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([{ rowNumber: 1, colNumber: 2 }]);
    fixture.detectChanges();
    const b = buttons(fixture.nativeElement);
    expect(b).toHaveLength(9);
    expect(b.filter(x => x.disabled).map(x => x.textContent!.trim())).toEqual(['1-2']);
  });

  it('renders the "ya comenzó" notice for a past functionId', () => {
    const { fixture } = setup({ list: () => [pastFn(1), fn(2)], functionId: '1' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.alert-error').textContent)
      .toContain('Esa función ya comenzó o no está disponible. Elegí otra.');
    expect(buttons(fixture.nativeElement)).toHaveLength(0);
  });
});

describe('TicketsComponent disabled seats', () => {
  const offRoom = { ...room, disabledSeats: [{ rowNumber: 1, colNumber: 2 }] };
  const list = () => [{ ...fn(1), room: offRoom }];
  const btns = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.seat'));

  it('renders disabled seats as unavailable with a distinct class, label and legend', () => {
    const { cmp, fixture, seats } = setup({ list });
    cmp.selectFunction(1);
    seats.get(1)![0].next([{ rowNumber: 2, colNumber: 2 }]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const all = btns(el);
    expect(all).toHaveLength(9);
    const off = all[1];
    expect(off.disabled).toBe(true);
    expect(off.classList).toContain('seat-off');
    expect(off.classList).not.toContain('seat-taken');
    expect(off.getAttribute('title')).toBe('Fuera de servicio');
    expect(off.getAttribute('aria-label')).toBe('Fila 1, Butaca 2, fuera de servicio');
    expect(all[4].classList).toContain('seat-taken');
    expect(all[4].classList).not.toContain('seat-off');
    expect(all[0].disabled).toBe(false);
    expect(el.querySelector('.seat-legend')!.textContent).toContain('Fuera de servicio');
  });

  it('cannot select a disabled seat but can select others, and never buys a disabled one', () => {
    const { cmp, fixture, buyTicket } = setup({ list });
    cmp.selectFunction(1);
    fixture.detectChanges();
    const all = btns(fixture.nativeElement as HTMLElement);
    all[1].click();
    fixture.detectChanges();
    expect(cmp.selectedSeat()).toBeNull();
    all[0].click();
    fixture.detectChanges();
    expect(cmp.selectedSeat()).toEqual({ row: 1, col: 1 });
    cmp.selectSeat(1, 2);
    expect(cmp.selectedSeat()).toEqual({ row: 1, col: 1 });
    expect(buyTicket).not.toHaveBeenCalled();
  });

  it('shows the backend "fuera de servicio" 400 like other errors', () => {
    const msg = 'La butaca Fila 1 Columna 2 está fuera de servicio.';
    const { cmp, fixture, buyTicket } = setup({ list });
    buyTicket.mockReturnValue({ subscribe: (o: { error: (e: unknown) => void }) => o.error(new HttpErrorResponse({ status: 400, error: { error: msg } })) });
    cmp.selectFunction(1);
    cmp.selectSeat(1, 1);
    cmp.confirmPurchase();
    fixture.detectChanges();
    expect(cmp.message()).toEqual({ type: 'error', text: msg });
    expect(cmp.buying()).toBe(false);
  });
});
