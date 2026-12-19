import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { Movie } from '../../models/movie.model';
import { CinemaFunction } from '../../models/cinema-function.model';
import { NOW, isUpcoming } from '../../utils/function-time';
import { FunctionDayGroup, formatFunctionTime, groupFunctionsByDay } from '../../utils/function-days';
import { formatDuration } from '../../utils/duration';
import { formatGenres } from '../../utils/genres';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';
import { PricePipe } from '../../pipes/price.pipe';
import { PosterComponent } from '../../shared/poster/poster';

const SITE_NAME = 'Cine Astral';

type MovieState = 'loading' | 'ready' | 'not-found';
type FunctionsState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-pelicula',
  standalone: true,
  imports: [RouterLink, RoomLabelPipe, PricePipe, PosterComponent],
  templateUrl: './pelicula.html',
  styleUrls: ['./pelicula.css']
})
export class PeliculaComponent implements OnInit {

  readonly genresText = formatGenres;
  readonly durationText = formatDuration;
  readonly timeText = formatFunctionTime;

  movie = signal<Movie | null>(null);
  movieState = signal<MovieState>('loading');
  groups = signal<FunctionDayGroup<CinemaFunction>[]>([]);
  functionsState = signal<FunctionsState>('loading');

  private movieService = inject(MovieService);
  private functionService = inject(FunctionService);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private now = inject(NOW);
  private destroyRef = inject(DestroyRef);

  private movieId = 0;
  /** Guards against a late response of a previous id / retry. */
  private requestSeq = 0;
  private previousTitle = this.titleService.getTitle();

  constructor() {
    this.destroyRef.onDestroy(() => this.titleService.setTitle(this.previousTitle));
  }

  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.load(params.get('id'));
    });
  }

  retryFunctions() {
    this.loadFunctions();
  }

  trackDay(group: FunctionDayGroup<CinemaFunction>) {
    return group.key;
  }

  private load(rawId: string | null) {
    const seq = ++this.requestSeq;
    this.movie.set(null);
    this.groups.set([]);
    if (rawId === null || !/^[1-9]\d*$/.test(rawId)) {
      this.movieState.set('not-found');
      return;
    }
    this.movieId = Number(rawId);
    this.movieState.set('loading');
    this.movieService.getMovie(this.movieId).subscribe({
      next: (movie) => {
        if (seq !== this.requestSeq) return;
        this.movie.set(movie);
        this.movieState.set('ready');
        this.titleService.setTitle(`${movie.title} · ${SITE_NAME}`);
      },
      error: () => {
        if (seq !== this.requestSeq) return;
        this.movieState.set('not-found');
      }
    });
    this.loadFunctions();
  }

  private loadFunctions() {
    const seq = this.requestSeq;
    const id = this.movieId;
    this.functionsState.set('loading');
    this.functionService.getAllFunctions().subscribe({
      next: (all) => {
        if (seq !== this.requestSeq) return;
        const now = this.now();
        const upcoming = all
          .filter(f => f.movie.id === id && isUpcoming(f.startTime, now))
          .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
        this.groups.set(groupFunctionsByDay(upcoming, now));
        this.functionsState.set('ready');
      },
      error: () => {
        if (seq !== this.requestSeq) return;
        this.functionsState.set('error');
      }
    });
  }
}
