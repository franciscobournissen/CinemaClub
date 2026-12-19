import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { TicketsComponent } from './tickets';
import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { NOW } from '../../utils/function-time';

const URL1 = 'https://image.tmdb.org/t/p/w342/a.jpg';
const room = { id: 1, name: 'A', totalRows: 2, totalCols: 2 };
const fn = (id: number, posterUrl: string | null) =>
  ({ id, room, movie: { id, title: 'Peli' + id, posterUrl }, startTime: '2030-01-01T10:00:00', price: 3500 });

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => new Date('2030-01-01T09:00:00') },
      { provide: FunctionService, useValue: { getAllFunctions: () => of([fn(1, URL1), fn(2, null)]), getOccupiedSeats: () => of([]) } },
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { buyTickets: vi.fn() } }
    ]
  });
  const fixture = TestBed.createComponent(TicketsComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance };
}

describe('TicketsComponent poster', () => {
  it('shows no poster until a function is selected', () => {
    expect(setup().el.querySelector('app-poster')).toBeNull();
  });

  it('shows a small poster of the selected function movie', () => {
    const { el, fixture, cmp } = setup();
    cmp.selectFunction(1);
    fixture.detectChanges();
    expect(el.querySelectorAll('app-poster')).toHaveLength(1);
    expect(el.querySelector('.poster-sm img')!.getAttribute('src')).toBe(URL1);
    expect(el.querySelector('.poster-sm img')!.getAttribute('alt')).toBe('Poster de Peli1');
  });

  it('shows the placeholder when the movie has no poster and follows the selection', () => {
    const { el, fixture, cmp } = setup();
    cmp.selectFunction(2);
    fixture.detectChanges();
    expect(el.querySelector('.poster-sm svg[role="img"]')!.getAttribute('aria-label')).toBe('Sin poster disponible para Peli2');
    cmp.selectFunction(1);
    fixture.detectChanges();
    expect(el.querySelector('.poster-sm img')).not.toBeNull();
  });
});
