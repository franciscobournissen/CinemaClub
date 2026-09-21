import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { UserService } from '../../services/user.service';

import { Movie } from '../../models/movie.model';
import { CinemaFunction } from '../../models/cinema-function.model';
import { CinemaRoom } from '../../models/cinema-room.model';
import { User } from '../../models/user.model';

import { RoomLabelPipe, roomLabel } from '../../pipes/room-label.pipe';

interface RoomSummary {
  room: CinemaRoom;
  capacity: number;
  sessions: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink, RoomLabelPipe],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit {

  private movieService = inject(MovieService);
  private functionService = inject(FunctionService);
  private userService = inject(UserService);

  movies = signal<Movie[]>([]);
  functions = signal<CinemaFunction[]>([]);
  users = signal<User[]>([]);

  // Una fuente por request; el dashboard está "cargando" hasta que responden las tres.
  private pending = signal(3);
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

  // Salas con sesiones próximas (no hay endpoint de salas, se infieren de las funciones).
  rooms = computed<RoomSummary[]>(() => {
    const byId = new Map<number, RoomSummary>();
    for (const f of this.upcomingFunctions()) {
      const entry = byId.get(f.room.id) ?? {
        room: f.room,
        capacity: f.room.totalRows * f.room.totalCols,
        sessions: 0
      };
      entry.sessions++;
      byId.set(f.room.id, entry);
    }
    return [...byId.values()];
  });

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
