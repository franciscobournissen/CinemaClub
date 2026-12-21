import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';

import { MisTicketsComponent } from './mis-tickets';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { authGuard } from '../../guards/auth.guards';
import { routes } from '../../app.routes';
import { NOW } from '../../utils/function-time';

const NOW_DATE = new Date('2026-12-20T12:00:00');

const t = (id: number, fn: string | undefined, title = 'M', posterUrl: string | null = null) => ({
  ticketId: id, movieTitle: title, roomName: '1', rowNumber: 2, colNumber: 5,
  purchaseDate: '2026-12-19T00:40:00', functionId: 10 + id, functionStartTime: fn, posterUrl
});

function setup(result$: unknown) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => NOW_DATE },
      { provide: AuthService, useValue: { user: () => ({ userId: 9, name: 'Ana' }) } },
      { provide: TicketService, useValue: { getTicketsByUser: vi.fn(() => result$) } }
    ]
  });
  const fixture = TestBed.createComponent(MisTicketsComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const titles = (el: ParentNode) => Array.from(el.querySelectorAll('.ticket-row strong')).map(e => e.textContent);

describe('MisTicketsComponent', () => {
  it('shows the function date in the stub with the "Función" caption', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00', 'Peli', 'http://x/p.jpg')]));
    const row = el.querySelector('.ticket-row')!;
    const stub = row.querySelector('time.ticket-stub')!;
    expect(stub.getAttribute('datetime')).toBe('2026-12-21T23:00:00');
    expect(row.querySelector('.ticket-caption')!.textContent!.trim()).toBe('Función');
    expect(row.querySelector('.ticket-day')!.textContent!.trim()).toBe('21');
    expect(row.querySelector('.ticket-month')!.textContent!.trim()).toBe('dic');
    expect(row.querySelector('.ticket-date')!.textContent!.trim()).toBe('23:00');
    expect(stub.querySelector('.visually-hidden')!.textContent!.trim()).toMatch(/^Función el lunes, 21 de diciembre de 2026, 11:00/);
    expect(row.querySelector('time')).toBe(stub);
  });

  it('shows the purchase date as a secondary line with its own time element', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00')]));
    const line = el.querySelector('.ticket-purchase')!;
    expect(line.textContent!.replace(/\s+/g, ' ').trim()).toBe('Comprada el 19 dic 2026, 00:40');
    expect(line.querySelector('time')!.getAttribute('datetime')).toBe('2026-12-19T00:40:00');
    expect(el.querySelectorAll('.ticket-row time')).toHaveLength(2);
  });

  it('shows movie, room and seat', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00', 'Peli')]));
    const row = el.querySelector('.ticket-row')!;
    expect(row.querySelector('strong')!.textContent).toBe('Peli');
    expect(row.textContent).toContain('Sala 1');
    expect(row.querySelector('.seat-chip')!.textContent!.trim()).toBe('Fila 2 · Asiento 5');
  });

  it('renders the poster image inside an aria-hidden container', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00', 'Peli', 'http://x/p.jpg')]));
    const wrap = el.querySelector('.ticket-poster')!;
    expect(wrap.getAttribute('aria-hidden')).toBe('true');
    expect(wrap.querySelector('app-poster img')!.getAttribute('src')).toBe('http://x/p.jpg');
  });

  it('sizes the poster from the card (fill), not with a fixed tiny size', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00', 'Peli', 'http://x/p.jpg')]));
    const poster = el.querySelector('.ticket-poster app-poster')!;
    expect(poster.querySelector('.poster-fill')).not.toBeNull();
    expect(poster.querySelector('.poster-sm')).toBeNull();
  });

  it('renders the placeholder when there is no poster', () => {
    const { el } = setup(of([t(1, '2026-12-21T23:00:00')]));
    const wrap = el.querySelector('.ticket-poster')!;
    expect(wrap.querySelector('app-poster')).not.toBeNull();
    expect(wrap.querySelector('img')).toBeNull();
    expect(wrap.querySelector('svg')).not.toBeNull();
  });

  it('groups into Próximas (ascending) and Pasadas (descending)', () => {
    const { el } = setup(of([
      t(1, '2026-12-25T20:00:00', 'Lejana'), t(2, '2026-12-21T20:00:00', 'Cercana'),
      t(3, '2026-12-10T20:00:00', 'Vieja'), t(4, '2026-12-18T20:00:00', 'Reciente')
    ]));
    const groups = Array.from(el.querySelectorAll('section.ticket-group'));
    expect(groups).toHaveLength(2);
    expect(groups.map(g => g.querySelector('h2')!.textContent)).toEqual(['Próximas', 'Pasadas']);
    groups.forEach(g => {
      expect(g.getAttribute('aria-labelledby')).toBe(g.querySelector('h2')!.id);
      expect(g.querySelectorAll('ul')).toHaveLength(1);
    });
    expect(titles(groups[0])).toEqual(['Cercana', 'Lejana']);
    expect(titles(groups[1])).toEqual(['Reciente', 'Vieja']);
  });

  it('shows the Finalizada badge and quieter style only in Pasadas', () => {
    const { el } = setup(of([t(1, '2026-12-25T20:00:00'), t(2, '2026-12-10T20:00:00')]));
    const [up, past] = Array.from(el.querySelectorAll('section.ticket-group'));
    expect(up.textContent).not.toContain('Finalizada');
    expect(up.querySelector('.ticket-past')).toBeNull();
    expect(past.querySelector('.ticket-badge')!.textContent!.trim()).toBe('Finalizada');
    expect(past.querySelector('.ticket-row')!.classList).toContain('ticket-past');
  });

  it('omits the heading of an empty group', () => {
    const { el } = setup(of([t(1, '2026-12-25T20:00:00')]));
    expect(Array.from(el.querySelectorAll('h2')).map(h => h.textContent)).toEqual(['Próximas']);
  });

  it('omits the Próximas heading when everything is past', () => {
    const { el } = setup(of([t(1, '2026-12-01T20:00:00')]));
    expect(Array.from(el.querySelectorAll('h2')).map(h => h.textContent)).toEqual(['Pasadas']);
  });

  it('treats a function starting exactly now as past', () => {
    const { el } = setup(of([t(1, '2026-12-20T12:00:00')]));
    expect(Array.from(el.querySelectorAll('h2')).map(h => h.textContent)).toEqual(['Pasadas']);
  });

  it('falls back to the purchase date with the "Compra" caption without functionStartTime', () => {
    const { el } = setup(of([t(1, undefined, 'Sin hora')]));
    const row = el.querySelector('.ticket-row')!;
    expect(row.querySelector('time.ticket-stub')!.getAttribute('datetime')).toBe('2026-12-19T00:40:00');
    expect(row.querySelector('.ticket-caption')!.textContent!.trim()).toBe('Compra');
    expect(row.querySelector('.visually-hidden')!.textContent!.trim()).toMatch(/^Comprada el /);
    expect(row.querySelector('.ticket-purchase')).toBeNull();
    expect(titles(el)).toEqual(['Sin hora']);
  });

  it('shows the new subtitle', () => {
    const { el } = setup(of([]));
    expect(el.querySelector('.page-subtitle')!.textContent).toBe('Tus entradas, las funciones más próximas primero.');
    expect(el.querySelector('h1')!.textContent).toBe('Mis tickets');
  });

  it('shows the empty state with a link to the cartelera', () => {
    const { el } = setup(of([]));
    expect(el.textContent).toContain('Todavía no compraste entradas.');
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/');
    expect(el.querySelector('h2')).toBeNull();
  });

  it('shows the loading state until the request resolves', () => {
    const s$ = new Subject<unknown[]>();
    const { fixture, el } = setup(s$);
    expect(el.textContent).toContain('Cargando tickets…');
    s$.next([t(1, '2026-12-25T20:00:00')]);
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
