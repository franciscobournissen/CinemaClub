import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { UserService } from '../../services/user.service';
import { TicketService } from '../../services/ticket.service';

import { Movie } from '../../models/movie.model';
import { CinemaFunction } from '../../models/cinema-function.model';
import { User } from '../../models/user.model';
import { SalesSummary } from '../../models/ticket.model';

import { RoomLabelPipe, roomLabel } from '../../pipes/room-label.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink, RoomLabelPipe],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit {

  private movieService = inject(MovieService);
  private functionService = inject(FunctionService);
  private userService = inject(UserService);
  private ticketService = inject(TicketService);

  movies = signal<Movie[]>([]);
  functions = signal<CinemaFunction[]>([]);
  users = signal<User[]>([]);
  summary = signal<SalesSummary | null>(null);

  // Una fuente por request; el dashboard está "cargando" hasta que responden las cuatro.
  private pending = signal(4);
  loading = computed(() => this.pending() > 0);
  loadError = signal(false);

  today = new Date();

  upcomingFunctions = computed(() => {
    const now = Date.now();
    return this.functions()
      .filter(f => new Date(f.startTime).getTime() >= now)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  });

  nextFunctions = computed(() => this.upcomingFunctions().slice(0, 5));
  nextFunction = computed(() => this.upcomingFunctions()[0] ?? null);

  featuredMovies = computed(() => this.movies().slice(0, 6));

  rooms = computed(() => this.summary()?.rooms ?? []);

  private roomsByMovie = computed(() => {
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

  roomsText(movieId: number): string {
    return this.roomsByMovie().get(movieId)?.join(', ') ?? 'Sin funciones próximas';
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
