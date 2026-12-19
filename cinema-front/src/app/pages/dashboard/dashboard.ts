import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';

import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { UserService } from '../../services/user.service';
import { TicketService } from '../../services/ticket.service';

import { Movie } from '../../models/movie.model';
import { CinemaFunction } from '../../models/cinema-function.model';
import { User } from '../../models/user.model';
import { SalesSummary } from '../../models/ticket.model';

import { NOW } from '../../utils/function-time';
import { FunctionOccupancy } from '../../models/ticket.model';
import { roomLabel } from '../../pipes/room-label.pipe';

import { DashboardMoviesComponent } from './dashboard-movies';
import { DashboardSummaryComponent } from './dashboard-summary';
import { DashboardUpcomingComponent } from './dashboard-upcoming';
import { DashboardSalesChartComponent } from './dashboard-sales-chart';
import { DashboardTopMoviesComponent } from './dashboard-top-movies';
import { DashboardRoomsComponent } from './dashboard-rooms';

/** Una función con menos de este % de ocupación se considera de "poca venta". */
export const LOW_SALES_THRESHOLD = 25;
/** Ventana (horas, inclusive) en la que se avisa la poca venta. */
export const LOW_SALES_WINDOW_HOURS = 48;

/** "$12.500" */
export function formatMoney(value: number): string {
  const n = Math.round(value ?? 0);
  const grouped = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-$' : '$') + grouped;
}

/** Poca venta: empieza entre ahora y 48 h inclusive (48 h exactas se marca) y ocupación < 25 (25 exacto no). */
export function isLowSales(f: Pick<FunctionOccupancy, 'startTime' | 'occupancy'>, now: Date): boolean {
  const diffMs = new Date(f.startTime).getTime() - now.getTime();
  return diffMs >= 0 && diffMs <= LOW_SALES_WINDOW_HOURS * 3600_000 && f.occupancy < LOW_SALES_THRESHOLD;
}

/** "2026-12-16" -> "mié 16" */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
  return `${wd} ${d}`;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    DatePipe,
    DashboardMoviesComponent,
    DashboardSummaryComponent,
    DashboardUpcomingComponent,
    DashboardSalesChartComponent,
    DashboardTopMoviesComponent,
    DashboardRoomsComponent
  ],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit {

  private movieService = inject(MovieService);
  private functionService = inject(FunctionService);
  private userService = inject(UserService);
  private ticketService = inject(TicketService);
  private now = inject(NOW);
  private destroyRef = inject(DestroyRef);

  movies = signal<Movie[]>([]);
  functions = signal<CinemaFunction[]>([]);
  users = signal<User[]>([]);
  summary = signal<SalesSummary | null>(null);

  // Una fuente por request; el dashboard está "cargando" hasta que responden las cuatro.
  private pending = signal(4);
  loading = computed(() => this.pending() > 0);
  loadError = signal(false);

  today = signal(this.now());

  constructor() {
    const id = setInterval(() => this.today.set(this.now()), 60_000);
    this.destroyRef.onDestroy(() => clearInterval(id));
  }

  dailySales = computed(() => this.summary()?.dailySales ?? []);

  /** Barras: altura relativa al máximo de entradas del período (máx = 100%, 0 = 0%). */
  dailyBars = computed(() => {
    const days = this.dailySales();
    const max = Math.max(0, ...days.map(d => d.ticketsSold));
    return days.map(d => ({
      ...d,
      pct: max > 0 ? (d.ticketsSold / max) * 100 : 0,
      label: dayLabel(d.date),
      money: formatMoney(d.revenue)
    }));
  });
  hasDailySales = computed(() => this.dailySales().some(d => d.ticketsSold > 0 || d.revenue > 0));

  /** Ranking: barra relativa a la película más vendida (la primera). */
  topMovies = computed(() => {
    const list = this.summary()?.topMovies ?? [];
    const first = list[0]?.ticketsSold ?? 0;
    return list.map((m, i) => ({
      ...m,
      rank: i + 1,
      pct: first > 0 ? (m.ticketsSold / first) * 100 : 0,
      money: formatMoney(m.revenue)
    }));
  });

  upcomingOccupancy = computed(() => {
    const now = this.today();
    return (this.summary()?.upcomingFunctions ?? []).map(f => ({
      ...f,
      lowSales: isLowSales(f, now)
    }));
  });

  upcomingFunctions = computed(() => {
    const now = this.today().getTime();
    return this.functions()
      .filter(f => new Date(f.startTime).getTime() >= now)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  });

  nextFunction = computed(() => this.upcomingFunctions()[0] ?? null);

  featuredMovies = computed(() => this.movies().slice(0, 6));

  rooms = computed(() => this.summary()?.rooms ?? []);

  readonly roomsByMovie = computed(() => {
    const byMovie = new Map<number, string[]>();
    for (const f of this.upcomingFunctions()) {
      const label = roomLabel(f.room.name);
      const list = byMovie.get(f.movie.id) ?? [];
      if (!list.includes(label)) {
        list.push(label);
      }
      byMovie.set(f.movie.id, list);
    }
    return byMovie;
  });

  ngOnInit() {
    this.movieService.getMovies().subscribe({
      next: (data) => { this.movies.set(data); this.done(); },
      error: (err) => this.fail('películas', err)
    });

    this.functionService.getAllFunctions().subscribe({
      next: (data) => { this.functions.set(data); this.done(); },
      error: (err) => this.fail('funciones', err)
    });

    this.userService.getUsers().subscribe({
      next: (data) => { this.users.set(data); this.done(); },
      error: (err) => this.fail('usuarios', err)
    });

    this.ticketService.getSalesSummary().subscribe({
      next: (data) => { this.summary.set(data); this.done(); },
      error: (err) => this.fail('ventas', err)
    });
  }

  private done() {
    this.pending.update(n => n - 1);
  }

  private fail(source: string, err: unknown) {
    console.error(`Error trayendo ${source}:`, err);
    this.loadError.set(true);
    this.done();
  }
}
