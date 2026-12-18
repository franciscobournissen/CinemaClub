import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { DashboardComponent, isLowSales, formatMoney } from './dashboard';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { UserService } from '../../services/user.service';
import { TicketService } from '../../services/ticket.service';
import { NOW } from '../../utils/function-time';
import { SalesSummary } from '../../models/ticket.model';

const NOW_DATE = new Date(2026, 11, 16, 12, 0, 0);

function iso(hoursFromNow: number): string {
  const d = new Date(NOW_DATE.getTime() + hoursFromNow * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

function summary(over: Partial<SalesSummary> = {}): SalesSummary {
  return {
    ticketsSold: 10, totalRevenue: 25000, averageOccupancy: 40, rooms: [],
    topMovies: [], dailySales: [], upcomingFunctions: [], ...over
  };
}

function setup(s: SalesSummary, movies: unknown[] = []): ComponentFixture<DashboardComponent> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: NOW, useValue: () => NOW_DATE },
      { provide: MovieService, useValue: { getMovies: () => of(movies) } },
      { provide: FunctionService, useValue: { getAllFunctions: () => of([]) } },
      { provide: UserService, useValue: { getUsers: () => of([]) } },
      { provide: TicketService, useValue: { getSalesSummary: () => of(s) } }
    ]
  });
  const fixture = TestBed.createComponent(DashboardComponent);
  fixture.detectChanges();
  return fixture;
}

const fn = (id: number, hours: number, occupancy: number) => ({
  functionId: id, movieTitle: 'Peli ' + id, roomName: 'Sala 1',
  startTime: iso(hours), capacity: 100, ticketsSold: occupancy, occupancy
});

describe('DashboardComponent', () => {
  it('escala las barras al máximo del período', () => {
    const f = setup(summary({
      dailySales: [
        { date: '2026-12-14', ticketsSold: 0, revenue: 0 },
        { date: '2026-12-15', ticketsSold: 5, revenue: 5000 },
        { date: '2026-12-16', ticketsSold: 10, revenue: 12500 }
      ]
    }));
    expect(f.componentInstance.dailyBars().map(b => b.pct)).toEqual([0, 50, 100]);
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('$12.500');
    expect(el.querySelectorAll('.chart-bar').length).toBe(3);
  });

  it('muestra estado vacío cuando todo el período es 0', () => {
    const f = setup(summary({ dailySales: [{ date: '2026-12-16', ticketsSold: 0, revenue: 0 }] }));
    expect(f.nativeElement.textContent).toContain('Sin ventas en los últimos 7 días.');
    expect(f.componentInstance.dailyBars()[0].pct).toBe(0);
  });

  it('renderiza el ranking con barra relativa a la primera', () => {
    const f = setup(summary({
      topMovies: [
        { movieId: 1, title: 'Alfa', ticketsSold: 10, revenue: 12500 },
        { movieId: 2, title: 'Beta', ticketsSold: 5, revenue: 6000 }
      ]
    }));
    expect(f.componentInstance.topMovies().map(m => [m.rank, m.pct])).toEqual([[1, 100], [2, 50]]);
    const text = f.nativeElement.textContent;
    expect(text).toContain('Alfa');
    expect(text).toContain('10 entradas vendidas');
    expect(text).toContain('$12.500');
  });

  it('muestra estados vacíos del ranking y de funciones', () => {
    const f = setup(summary());
    expect(f.nativeElement.textContent).toContain('Todavía no hay ventas.');
    expect(f.nativeElement.textContent).toContain('No hay funciones próximas.');
  });

  it('lista funciones con ocupación y marca "Poca venta" solo cuando corresponde', () => {
    const f = setup(summary({
      upcomingFunctions: [fn(1, 10, 10), fn(2, 10, 25), fn(3, 48, 24.9), fn(4, 49, 5)]
    }));
    const rows = Array.from((f.nativeElement as HTMLElement).querySelectorAll('.upcoming-row'));
    expect(rows.length).toBe(4);
    expect(rows.map(r => r.textContent!.includes('Poca venta'))).toEqual([true, false, true, false]);
    expect(rows[0].textContent).toContain('10/100 vendidas');
    expect(rows[0].textContent).toContain('10%');
  });

  it('isLowSales respeta los límites', () => {
    expect(isLowSales({ startTime: iso(48), occupancy: 24.9 }, NOW_DATE)).toBe(true);
    expect(isLowSales({ startTime: iso(49), occupancy: 0 }, NOW_DATE)).toBe(false);
    expect(isLowSales({ startTime: iso(1), occupancy: 25 }, NOW_DATE)).toBe(false);
    expect(isLowSales({ startTime: iso(-1), occupancy: 0 }, NOW_DATE)).toBe(false);
  });

  it('tolera arrays ausentes', () => {
    const f = setup({ ticketsSold: 0, totalRevenue: 0, averageOccupancy: 0, rooms: [] } as unknown as SalesSummary);
    const text = f.nativeElement.textContent;
    expect(text).toContain('Sin ventas en los últimos 7 días.');
    expect(text).toContain('Todavía no hay ventas.');
    expect(text).toContain('No hay funciones próximas.');
  });

  it('formatMoney agrupa miles', () => {
    expect(formatMoney(1500)).toBe('$1.500');
  });

  it('muestra todos los géneros de cada película en cartelera', () => {
    const f = setup(summary(), [{ id: 1, title: 'Avengers', genres: ['Acción', 'Ciencia ficción'], lengthMin: 176, classification: '+13' }]);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.movie-genre')!.textContent!.trim()).toBe('Acción · Ciencia ficción');
  });
});
