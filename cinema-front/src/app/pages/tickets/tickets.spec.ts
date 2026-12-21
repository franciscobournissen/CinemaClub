import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { TicketsComponent } from './tickets';
import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { OccupiedSeat } from '../../models/ticket.model';
import { NOW } from '../../utils/function-time';

const room = { id: 1, name: 'A', totalRows: 3, totalCols: 3 };
const fn = (id: number) => ({ id, room, movie: { title: 'M' }, startTime: '2030-01-01T10:00:00', price: 3500 });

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
  const buyTickets = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => new Date(NOW_ISO) },
      ...(opts.functionId
        ? [{ provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ functionId: opts.functionId })) } }]
        : []),
      { provide: FunctionService, useValue: { getAllFunctions: () => { try { return of(list()); } catch (e) { return throwError(() => e); } }, getOccupiedSeats } },
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { buyTickets } }
    ]
  });
  const fixture = TestBed.createComponent(TicketsComponent);
  fixture.detectChanges();
  return { cmp: fixture.componentInstance, fixture, seats, getOccupiedSeats, buyTickets };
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

  it('re-fetches after a "¡Bloqueado!" 409 and drops only the now-occupied seats', () => {
    const { cmp, seats, getOccupiedSeats, buyTickets } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.toggleSeat(2, 2);
    cmp.toggleSeat(1, 1);
    const text = '¡Bloqueado! El asiento Fila 2 Columna 2 ya está ocupado para esta función.';
    const err$ = new Subject<never>();
    buyTickets.mockReturnValue(err$);
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 409, error: { error: text, status: 409, timestamp: 't' } }));
    expect(getOccupiedSeats).toHaveBeenCalledTimes(2);
    expect(cmp.buying()).toBe(false);
    expect(cmp.message()).toEqual({ type: 'error', text });
    seats.get(1)![1].next([{ rowNumber: 2, colNumber: 2 }]);
    expect(cmp.isOccupied(2, 2)).toBe(true);
    expect(cmp.isSelected(2, 2)).toBe(false);
    expect(cmp.isSelected(1, 1)).toBe(true);
    expect(cmp.selectedCount()).toBe(1);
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
    const { cmp, seats, getOccupiedSeats, buyTickets } = setup({ list: () => current });
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.toggleSeat(1, 1);
    const text = 'La función de «M» ya comenzó (01/01 10:00); no se pueden comprar entradas.';
    const err$ = new Subject<never>();
    buyTickets.mockReturnValue(err$);
    current = [fn(2)];
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 409, error: { error: text, status: 409, timestamp: 't' } }));
    expect(cmp.message()).toEqual({ type: 'error', text });
    expect(cmp.functions().map(f => f.id)).toEqual([2]);
    expect(cmp.selectedFunctionId()).toBeNull();
    expect(cmp.selectedCount()).toBe(0);
    expect(getOccupiedSeats).toHaveBeenCalledTimes(1);
  });

  it('shows the backend message on 400', () => {
    const { cmp, seats, buyTickets } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.toggleSeat(1, 1);
    const err$ = new Subject<never>();
    buyTickets.mockReturnValue(err$);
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
    cmp.toggleSeat(1, 1);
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
    const { cmp, seats, buyTickets } = setup();
    cmp.selectFunction(1);
    seats.get(1)![0].next([]);
    cmp.toggleSeat(1, 1);
    buyTickets.mockReturnValue(new Subject());
    cmp.confirmPurchase();
    cmp.confirmPurchase();
    expect(cmp.buying()).toBe(true);
    expect(buyTickets).toHaveBeenCalledTimes(1);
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
        { provide: TicketService, useValue: { buyTickets: vi.fn() } }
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
    expect(b.filter(x => x.disabled).map(x => x.getAttribute('aria-label'))).toEqual(['Fila 1, asiento 2, ocupado']);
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
    expect(off.getAttribute('aria-label')).toBe('Fila 1, asiento 2, fuera de servicio');
    expect(all[4].classList).toContain('seat-taken');
    expect(all[4].classList).not.toContain('seat-off');
    expect(all[0].disabled).toBe(false);
    expect(el.querySelector('.seat-legend')!.textContent).toContain('Fuera de servicio');
  });

  it('cannot select a disabled seat but can select others, and never buys a disabled one', () => {
    const { cmp, fixture, buyTickets } = setup({ list });
    cmp.selectFunction(1);
    fixture.detectChanges();
    const all = btns(fixture.nativeElement as HTMLElement);
    all[1].click();
    fixture.detectChanges();
    expect(cmp.selectedCount()).toBe(0);
    all[0].click();
    fixture.detectChanges();
    expect(cmp.selectedSeats()).toEqual([{ row: 1, col: 1 }]);
    cmp.toggleSeat(1, 2);
    expect(cmp.selectedSeats()).toEqual([{ row: 1, col: 1 }]);
    expect(buyTickets).not.toHaveBeenCalled();
  });

  it('shows the backend "fuera de servicio" 400 like other errors', () => {
    const msg = 'La butaca Fila 1 Columna 2 está fuera de servicio.';
    const { cmp, fixture, buyTickets } = setup({ list });
    buyTickets.mockReturnValue({ subscribe: (o: { error: (e: unknown) => void }) => o.error(new HttpErrorResponse({ status: 400, error: { error: msg } })) });
    cmp.selectFunction(1);
    cmp.toggleSeat(1, 1);
    cmp.confirmPurchase();
    fixture.detectChanges();
    expect(cmp.message()).toEqual({ type: 'error', text: msg });
    expect(cmp.buying()).toBe(false);
  });
});

describe('TicketsComponent multi-seat selection', () => {
  const ready = (opts: Parameters<typeof setup>[0] = {}) => {
    const t = setup(opts);
    t.cmp.selectFunction(1);
    t.seats.get(1)![0].next([{ rowNumber: 3, colNumber: 3 }]);
    t.fixture.detectChanges();
    return t;
  };
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const buyBtn = (f: { nativeElement: unknown }) => el(f).querySelector<HTMLButtonElement>('.buy-btn')!;
  const chips = (f: { nativeElement: unknown }) =>
    Array.from(el(f).querySelectorAll('.seat-chip')).map(c => c.textContent!.replace('×', '').trim());

  it('toggles a free seat on and off', () => {
    const { cmp } = ready();
    cmp.toggleSeat(1, 1);
    expect(cmp.isSelected(1, 1)).toBe(true);
    cmp.toggleSeat(1, 1);
    expect(cmp.isSelected(1, 1)).toBe(false);
    expect(cmp.selectedCount()).toBe(0);
  });

  it('does not select occupied seats', () => {
    const { cmp } = ready();
    cmp.toggleSeat(3, 3);
    expect(cmp.selectedCount()).toBe(0);
  });

  it('supports several seats and orders them by row then col', () => {
    const { cmp, fixture } = ready();
    cmp.toggleSeat(2, 1);
    cmp.toggleSeat(1, 3);
    cmp.toggleSeat(1, 2);
    expect(cmp.selectedSeats()).toEqual([{ row: 1, col: 2 }, { row: 1, col: 3 }, { row: 2, col: 1 }]);
    fixture.detectChanges();
    expect(chips(fixture)).toEqual(['Fila 1 · Asiento 2', 'Fila 1 · Asiento 3', 'Fila 2 · Asiento 1']);
  });

  it('updates the subtotal live: 1, 2, 3 seats, deselect and clear', () => {
    const { cmp, fixture } = ready();
    const subtotal = () => el(fixture).querySelector('.summary-subtotal')!.textContent!.trim();
    expect(subtotal()).toContain('$0');
    cmp.toggleSeat(1, 1); fixture.detectChanges();
    expect(subtotal()).toContain('$3.500');
    cmp.toggleSeat(1, 2); fixture.detectChanges();
    expect(subtotal()).toContain('$7.000');
    cmp.toggleSeat(1, 3); fixture.detectChanges();
    expect(subtotal()).toContain('$10.500');
    expect(cmp.subtotal()).toBe(10500);
    cmp.toggleSeat(1, 2); fixture.detectChanges();
    expect(subtotal()).toContain('$7.000');
    cmp.clearSelection(); fixture.detectChanges();
    expect(subtotal()).toContain('$0');
    expect(cmp.selectedCount()).toBe(0);
  });

  it('shows the price per ticket and the empty state', () => {
    const { fixture } = ready();
    expect(el(fixture).textContent).toContain('Elegí una o más butacas.');
    expect(el(fixture).querySelector('.summary-price')!.textContent).toContain('$3.500');
  });

  it('buy button: disabled when empty or buying, accessible name carries count and total', () => {
    const { cmp, fixture, buyTickets } = ready();
    expect(buyBtn(fixture).disabled).toBe(true);
    expect(buyBtn(fixture).textContent!.trim()).toBe('Comprar');
    expect(buyBtn(fixture).hasAttribute('aria-label')).toBe(false);
    cmp.toggleSeat(1, 1); fixture.detectChanges();
    expect(buyBtn(fixture).textContent!.trim()).toBe('Comprar');
    expect(buyBtn(fixture).getAttribute('aria-label')).toBe('Comprar 1 entrada · $3.500');
    expect(buyBtn(fixture).disabled).toBe(false);
    cmp.toggleSeat(1, 2); fixture.detectChanges();
    expect(buyBtn(fixture).getAttribute('aria-label')).toBe('Comprar 2 entradas · $7.000');
    buyTickets.mockReturnValue(new Subject());
    cmp.confirmPurchase(); fixture.detectChanges();
    expect(buyBtn(fixture).disabled).toBe(true);
    expect(buyBtn(fixture).textContent!.trim()).toBe('Comprando…');
  });

  it('keeps count and subtotal next to the buy button in the pinned bar', () => {
    const { cmp, fixture } = ready();
    cmp.toggleSeat(1, 1); cmp.toggleSeat(1, 2); fixture.detectChanges();
    const bar = el(fixture).querySelector('.buy-bar')!;
    expect(bar.querySelector('.buy-count')!.textContent!.trim()).toBe('2 entradas');
    expect(bar.querySelector('.summary-subtotal')!.textContent).toContain('$7.000');
    expect(bar.querySelector('.buy-btn')).not.toBeNull();
  });

  it('chip × and «Limpiar selección» deselect', () => {
    const { cmp, fixture } = ready();
    cmp.toggleSeat(1, 1);
    cmp.toggleSeat(1, 2);
    fixture.detectChanges();
    el(fixture).querySelector<HTMLButtonElement>('.seat-chip button')!.click();
    fixture.detectChanges();
    expect(cmp.selectedSeats()).toEqual([{ row: 1, col: 2 }]);
    const clear = Array.from(el(fixture).querySelectorAll('button')).find(b => b.textContent!.includes('Limpiar selección'))!;
    clear.click();
    fixture.detectChanges();
    expect(cmp.selectedCount()).toBe(0);
  });

  it('buys all seats with the right payload and reflects the success', () => {
    const { cmp, fixture, buyTickets, getOccupiedSeats } = ready();
    cmp.toggleSeat(2, 2);
    cmp.toggleSeat(1, 1);
    const res$ = new Subject<unknown>();
    buyTickets.mockReturnValue(res$);
    cmp.confirmPurchase();
    expect(buyTickets).toHaveBeenCalledWith({
      userId: 9, functionId: 1,
      seats: [{ rowNumber: 1, colNumber: 1 }, { rowNumber: 2, colNumber: 2 }]
    });
    expect(cmp.buying()).toBe(true);
    res$.next({ tickets: [], totalPaid: 7000 });
    fixture.detectChanges();
    expect(cmp.buying()).toBe(false);
    expect(cmp.selectedCount()).toBe(0);
    expect(cmp.isOccupied(1, 1)).toBe(true);
    expect(cmp.isOccupied(2, 2)).toBe(true);
    expect(getOccupiedSeats).toHaveBeenCalledTimes(2);
    const status = el(fixture).querySelector('[role="status"]')!;
    expect(status.textContent).toContain('¡Compra realizada! 2 entradas por $7.000.');
    expect(status.querySelector('a')!.getAttribute('href')).toBe('/mis-tickets');
    expect(status.querySelector('a')!.textContent).toContain('Ver mis tickets');
  });

  it('uses singular in the success message', () => {
    const { cmp, buyTickets } = ready();
    cmp.toggleSeat(1, 1);
    buyTickets.mockReturnValue(of({ tickets: [], totalPaid: 3500 }));
    cmp.confirmPurchase();
    expect(cmp.message()).toEqual({ type: 'success', text: '¡Compra realizada! 1 entrada por $3.500.' });
  });

  it('shows the 403 message and resets buying', () => {
    const { cmp, buyTickets } = ready();
    cmp.toggleSeat(1, 1);
    buyTickets.mockReturnValue(new Subject().asObservable());
    const err$ = new Subject<never>();
    buyTickets.mockReturnValue(err$);
    cmp.confirmPurchase();
    err$.error(new HttpErrorResponse({ status: 403, error: { error: 'x' } }));
    expect(cmp.message()).toEqual({ type: 'error', text: 'No tenés permiso para realizar esta compra.' });
    expect(cmp.buying()).toBe(false);
    expect(cmp.selectedCount()).toBe(1);
  });

  it('shows nothing on 401 and resets buying', () => {
    const { cmp, buyTickets } = ready();
    cmp.toggleSeat(1, 1);
    buyTickets.mockReturnValue({ subscribe: (o: { error: (e: unknown) => void }) => o.error(new HttpErrorResponse({ status: 401 })) });
    cmp.confirmPurchase();
    expect(cmp.message()).toBeNull();
    expect(cmp.buying()).toBe(false);
  });

  it('uses the generic fallback for errors without body and resets buying', () => {
    const { cmp, buyTickets } = ready();
    cmp.toggleSeat(1, 1);
    buyTickets.mockReturnValue({ subscribe: (o: { error: (e: unknown) => void }) => o.error(new HttpErrorResponse({ status: 500 })) });
    cmp.confirmPurchase();
    expect(cmp.message()).toEqual({ type: 'error', text: 'No pudimos completar la compra. Intentá de nuevo.' });
    expect(cmp.buying()).toBe(false);
  });

  it('clears the selection when changing function', () => {
    const { cmp } = ready();
    cmp.toggleSeat(1, 1);
    cmp.selectFunction(2);
    expect(cmp.selectedCount()).toBe(0);
  });

  it('no longer renders «Mis tickets» on the purchase page', () => {
    const { fixture } = ready();
    expect(el(fixture).textContent).not.toContain('Mis tickets');
    expect(el(fixture).querySelector('.my-tickets')).toBeNull();
  });
});

describe('TicketsComponent seat map DOM', () => {
  const setupMap = () => {
    const t = setup({ list: () => [{ ...fn(1), room: { ...room, disabledSeats: [{ rowNumber: 1, colNumber: 2 }] } }] });
    t.cmp.selectFunction(1);
    t.seats.get(1)![0].next([{ rowNumber: 2, colNumber: 3 }]);
    t.cmp.toggleSeat(1, 1);
    t.fixture.detectChanges();
    return t;
  };
  const seatBtns = (f: { nativeElement: unknown }) =>
    Array.from((f.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button.seat'));

  it('shows only the column number inside each seat', () => {
    const { fixture } = setupMap();
    expect(seatBtns(fixture).map(b => b.textContent!.trim())).toEqual(['1', '2', '3', '1', '2', '3', '1', '2', '3']);
  });

  it('renders row labels, the screen bar and the scroll container', () => {
    const { fixture } = setupMap();
    const root = fixture.nativeElement as HTMLElement;
    expect(Array.from(root.querySelectorAll('.row-label')).map(r => r.textContent!.trim())).toEqual(['1', '2', '3']);
    expect(root.querySelector('.screen')!.textContent).toContain('PANTALLA');
    expect(root.querySelector('.seat-scroll .seat-grid')).not.toBeNull();
  });

  it('exposes state through aria-label and aria-pressed', () => {
    const { fixture } = setupMap();
    const b = seatBtns(fixture);
    expect(b[0].getAttribute('aria-label')).toBe('Fila 1, asiento 1, seleccionado');
    expect(b[0].getAttribute('aria-pressed')).toBe('true');
    expect(b[1].getAttribute('aria-label')).toBe('Fila 1, asiento 2, fuera de servicio');
    expect(b[1].hasAttribute('aria-pressed')).toBe(false);
    expect(b[5].getAttribute('aria-label')).toBe('Fila 2, asiento 3, ocupado');
    expect(b[5].hasAttribute('aria-pressed')).toBe(false);
    expect(b[2].getAttribute('aria-label')).toBe('Fila 1, asiento 3');
    expect(b[2].getAttribute('aria-pressed')).toBe('false');
  });

  it('clicking seats toggles them via the DOM', () => {
    const { fixture, cmp } = setupMap();
    seatBtns(fixture)[2].click();
    fixture.detectChanges();
    expect(cmp.selectedCount()).toBe(2);
    seatBtns(fixture)[2].click();
    expect(cmp.selectedCount()).toBe(1);
  });
});

describe('TicketsComponent function picker integration', () => {
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;

  it('does not render the buy bar until a function is selected', () => {
    const { fixture } = setup();
    expect(el(fixture).querySelector('.buy-bar')).toBeNull();
  });

  it('selecting a function in the picker loads its seat map and shows the bar', () => {
    const { fixture, cmp, getOccupiedSeats } = setup();
    el(fixture).querySelector<HTMLButtonElement>('.func-option')!.click();
    fixture.detectChanges();
    expect(cmp.selectedFunctionId()).toBe(1);
    expect(getOccupiedSeats).toHaveBeenCalledWith(1);
    expect(el(fixture).querySelectorAll('button.seat')).toHaveLength(9);
    expect(el(fixture).querySelector('.buy-bar .buy-btn')).not.toBeNull();
  });

  it('marks the preselected functionId as pressed in the picker', () => {
    const { fixture } = setup({ functionId: '2' });
    const pressed = Array.from(el(fixture).querySelectorAll('.func-option')).map(b => b.getAttribute('aria-pressed'));
    expect(pressed).toEqual(['false', 'true']);
  });

  it('reports a failed first load in the picker and recovers on retry', () => {
    let calls = 0;
    const { fixture, cmp } = setup({
      list: () => { if (++calls === 1) throw new Error('boom'); return [fn(1), fn(2)]; }
    });
    expect(cmp.functionsStatus()).toBe('error');
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('No pudimos cargar las funciones');
    expect(el(fixture).textContent).not.toContain('No hay funciones próximas');
    el(fixture).querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    fixture.detectChanges();
    expect(cmp.functionsStatus()).toBe('ready');
    expect(el(fixture).querySelectorAll('.func-option')).toHaveLength(2);
  });
});
