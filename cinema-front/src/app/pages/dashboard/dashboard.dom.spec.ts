import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { DashboardComponent } from './dashboard';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { UserService } from '../../services/user.service';
import { TicketService } from '../../services/ticket.service';
import { NOW } from '../../utils/function-time';

const NOW_DATE = new Date(2026, 11, 16, 12, 0, 0);
const iso = (h: number) => {
  const d = new Date(NOW_DATE.getTime() + h * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
};

const movie = { id: 1, title: 'Dune', genres: ['Ciencia ficción'], lengthMin: 155, classification: '+13' };
const cinemaFn = { id: 9, movie, room: { id: 5, name: 'Sala 1' }, startTime: iso(5), price: 4000 };
const summary = {
  ticketsSold: 15, totalRevenue: 37500, averageOccupancy: 42.5,
  rooms: [{ roomId: 5, roomName: 'Sala 1', capacity: 100, functions: 2, ticketsSold: 60, occupancy: 30 }],
  topMovies: [
    { movieId: 1, title: 'Dune', ticketsSold: 10, revenue: 25000 },
    { movieId: 2, title: 'Alien', ticketsSold: 1, revenue: 2500 }
  ],
  dailySales: [
    { date: '2026-12-15', ticketsSold: 5, revenue: 5000 },
    { date: '2026-12-16', ticketsSold: 10, revenue: 20000 }
  ],
  upcomingFunctions: [
    { functionId: 9, movieTitle: 'Dune', roomName: 'Sala 1', startTime: iso(5), capacity: 100, ticketsSold: 10, occupancy: 10 }
  ]
};

function render(): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => NOW_DATE },
      { provide: MovieService, useValue: { getMovies: () => of([movie]) } },
      { provide: FunctionService, useValue: { getAllFunctions: () => of([cinemaFn]) } },
      { provide: UserService, useValue: { getUsers: () => of([{ id: 1 }, { id: 2 }]) } },
      { provide: TicketService, useValue: { getSalesSummary: () => of(summary) } }
    ]
  });
  const fixture = TestBed.createComponent(DashboardComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Dashboard DOM through subcomponents', () => {
  it('keeps the cards as direct children of the two grid columns', () => {
    const el = render();
    const cols = el.querySelectorAll('.dashboard-col');
    expect(cols).toHaveLength(2);
    expect(el.querySelectorAll('.dashboard-col .card')).toHaveLength(6);
    expect(Array.from(el.querySelectorAll('.card-title')).map(t => t.textContent!.trim())).toEqual([
      'Películas en cartelera', 'Resumen', 'Próximas funciones',
      'Ventas de los últimos 7 días', 'Películas más vendidas', 'Ocupación de salas'
    ]);
  });

  it('renders the movie card with its rooms', () => {
    const el = render();
    expect(el.querySelector('.movie-name')!.textContent).toContain('Dune');
    expect(el.querySelector('.movie-rooms')!.textContent!.trim()).toBe('Sala 1');
    expect(el.querySelector('.card-link')!.getAttribute('href')).toBe('/admin/peliculas');
  });

  it('shows the real poster of each movie, or the shared placeholder when it has none', () => {
    const el = render();
    // The fixture movie has no posterUrl: the shared poster component draws its placeholder.
    expect(el.querySelector('.movie-item app-poster svg[role="img"]')!.getAttribute('aria-label')).toBe('Sin poster disponible para Dune');
    expect(el.querySelector('.movie-item .poster-md')).not.toBeNull();
    // The old text-on-gradient box that cut long titles is gone.
    expect(el.querySelector('.movie-item span')).toBeNull();
  });

  it('titles the page «Panel general»', () => {
    expect(render().querySelector('h1')!.textContent!.trim()).toBe('Panel general');
  });

  it('renders the headline numbers and summary rows', () => {
    const el = render();
    const kpis = Array.from(el.querySelectorAll('.kpi')).map(k => k.textContent!.replace(/\s+/g, ' ').trim());
    expect(kpis).toEqual(['$37,500 Ventas totales', '15 Entradas vendidas', '42.5% Ocupación media']);
    const rows = Array.from(el.querySelectorAll('.summary-row dd')).map(d => d.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows.slice(0, 4)).toEqual(['1', '1', '1', '2']);
    expect(rows[4]).toContain('· Dune');
  });

  it('renders the low-sales badge, the sales chart, top movies and room bars', () => {
    const el = render();
    expect(el.querySelector('.upcoming-row .badge-low')!.textContent!.trim()).toBe('Poca venta');
    expect(el.querySelector('.upcoming-row')!.textContent).toContain('10/100 vendidas');

    const bars = Array.from(el.querySelectorAll<HTMLElement>('.chart-bar')).map(b => b.style.height);
    expect(bars).toEqual(['50%', '100%']);
    expect(el.querySelector('.chart-money')!.textContent!.trim()).toBe('$5.000');

    const top = Array.from(el.querySelectorAll('.top-row'));
    expect(top).toHaveLength(2);
    expect(top[0].textContent).toContain('10 entradas vendidas');
    expect(top[1].textContent).toContain('1 entrada vendida');
    expect(top[1].querySelector<HTMLElement>('.bar-fill')!.style.width).toBe('10%');

    const room = el.querySelector('.room-row')!;
    expect(room.textContent).toContain('30%');
    expect(room.textContent).toContain('60 de 200 asientos');
    expect(room.querySelector<HTMLElement>('.bar-fill')!.style.width).toBe('30%');
  });
});
