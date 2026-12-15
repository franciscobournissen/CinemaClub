import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';

import { TicketsComponent } from './tickets';
import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { OccupiedSeat } from '../../models/ticket.model';

const room = { id: 1, name: 'A', totalRows: 3, totalCols: 3 };
const fn = (id: number) => ({ id, room, movie: { title: 'M' }, startTime: '2030-01-01T10:00:00' });

function setup() {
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
      { provide: FunctionService, useValue: { getAllFunctions: () => of([fn(1), fn(2)]), getOccupiedSeats } },
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { getTicketsByUser: () => of([]), buyTicket } }
    ]
  });
  const fixture = TestBed.createComponent(TicketsComponent);
  fixture.detectChanges();
  return { cmp: fixture.componentInstance, seats, getOccupiedSeats, buyTicket };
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
});
