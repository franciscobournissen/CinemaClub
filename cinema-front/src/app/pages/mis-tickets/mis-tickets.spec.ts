import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';

import { MisTicketsComponent } from './mis-tickets';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { authGuard } from '../../guards/auth.guards';
import { routes } from '../../app.routes';

const t = (id: number, date: string, title = 'M') =>
  ({ ticketId: id, movieTitle: title, roomName: '1', rowNumber: 2, colNumber: 5, purchaseDate: date });

function setup(result$: unknown) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { getTicketsByUser: vi.fn(() => result$) } }
    ]
  });
  const fixture = TestBed.createComponent(MisTicketsComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('MisTicketsComponent', () => {
  it('lists tickets newest first with movie, room, seat and date', () => {
    const { el } = setup(of([
      t(1, '2030-01-01T10:00:00', 'Vieja'), t(3, '2030-03-01T10:00:00', 'Nueva'), t(2, '2030-02-01T10:00:00', 'Media')
    ]));
    const rows = Array.from(el.querySelectorAll('.ticket-row'));
    expect(rows.map(r => r.querySelector('strong')!.textContent)).toEqual(['Nueva', 'Media', 'Vieja']);
    expect(rows[0].textContent).toContain('Sala 1');
    expect(rows[0].textContent).toContain('Fila 2 · Asiento 5');
    expect(rows[0].querySelector('.seat-chip')!.textContent!.trim()).toBe('Fila 2 · Asiento 5');
    expect(rows[0].querySelector('time[datetime="2030-03-01T10:00:00"]')).not.toBeNull();
    expect(rows[0].querySelector('.ticket-day')!.textContent!.trim()).toBe('1');
    expect(rows[0].querySelector('.ticket-date')!.textContent!.trim()).toBe('10:00');
    expect(rows[0].querySelector('.visually-hidden')!.textContent!.trim()).toMatch(/^Comprada el /);
    // The stub date is the purchase date, not the showtime: it must say so.
    expect(rows[0].querySelector('.ticket-caption')!.textContent!.trim()).toBe('Compra');
    expect(rows[0].closest('ul')!.querySelectorAll(':scope > li')).toHaveLength(3);
  });

  it('shows the empty state with a link to the cartelera', () => {
    const { el } = setup(of([]));
    expect(el.textContent).toContain('Todavía no compraste entradas.');
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/');
  });

  it('shows the loading state until the request resolves', () => {
    const s$ = new Subject<unknown[]>();
    const { fixture, el } = setup(s$);
    expect(el.textContent).toContain('Cargando tickets…');
    s$.next([t(1, '2030-01-01T10:00:00')]);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Cargando tickets…');
    expect(el.querySelectorAll('.ticket-row')).toHaveLength(1);
  });

  it('shows an error state', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const s$ = new Subject<unknown[]>();
    const { fixture, el } = setup(s$);
    s$.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')!.textContent).toContain('No pudimos cargar tus tickets.');
    expect(el.textContent).not.toContain('Todavía no compraste');
  });
});

describe('mis-tickets route', () => {
  it('is a child of the client layout guarded by authGuard', () => {
    const layout = routes.find(r => r.path === '' && r.children)!;
    const route = layout.children!.find(r => r.path === 'mis-tickets')!;
    expect(route.canActivate).toEqual([authGuard]);
  });

  it('redirects a visitor to /login with the returnUrl', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { isLoggedIn: () => false } }]
    });
    const router = TestBed.inject(Router);
    const result = TestBed.runInInjectionContext(() => authGuard({} as never, { url: '/mis-tickets' } as never));
    expect(router.serializeUrl(result as never)).toBe('/login?returnUrl=%2Fmis-tickets');
  });
});
