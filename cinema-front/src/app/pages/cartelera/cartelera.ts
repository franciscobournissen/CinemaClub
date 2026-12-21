import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MovieService } from '../../services/movie.service';
import { Movie } from '../../models/movie.model';
import { formatGenres } from '../../utils/genres';
import { formatDuration } from '../../utils/duration';
import { PosterComponent } from '../../shared/poster/poster';
import { SearchBoxComponent } from '../../shared/search-box/search-box';
import { buildSearchIndex, searchIndex } from '../../utils/movie-search';

type CarteleraState = 'loading' | 'ready' | 'error';

/** How many placeholder cards reserve the grid's space while the movies load. */
const SKELETON_COUNT = 6;

/** Delay before the typed query is written to the URL (filtering itself is instant). */
const URL_SYNC_DELAY_MS = 300;

/** Longest `q` value accepted from the URL. */
const MAX_QUERY_LENGTH = 100;

@Component({
  selector: 'app-cartelera',
  standalone: true,
  imports: [RouterLink, PosterComponent, SearchBoxComponent],
  templateUrl: './cartelera.html',
  styleUrls: ['./cartelera.css']
})
export class CarteleraComponent implements OnInit {

  readonly genresText = formatGenres;
  readonly durationText = formatDuration;
  readonly skeletons = Array.from({ length: SKELETON_COUNT }, (_, i) => i);

  movies = signal<Movie[]>([]);
  state = signal<CarteleraState>('loading');

  private route = inject(ActivatedRoute);
  private router = inject(Router);

  /** Last `q` value known to be in the URL (trimmed, empty when absent). */
  private urlQuery = (this.route.snapshot.queryParamMap.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH);
  private syncTimer: ReturnType<typeof setTimeout> | undefined;

  query = signal(this.urlQuery);
  /** Built once per movies list, never per keystroke. */
  private index = computed(() => buildSearchIndex(this.movies(), m => m.title));
  visibleMovies = computed(() => searchIndex(this.index(), this.query()));

  private movieService = inject(MovieService);
  private destroyRef = inject(DestroyRef);

  /** Guards against a late response of a previous attempt overwriting a newer one. */
  private requestSeq = 0;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.syncTimer);
    });
    effect(() => this.scheduleUrlSync(this.query().trim()));
  }

  ngOnInit() {
    this.reload();
  }

  reload() {
    const seq = ++this.requestSeq;
    this.state.set('loading');
    this.movieService.getMovies().subscribe({
      next: (data) => {
        if (this.destroyed || seq !== this.requestSeq) return;
        this.movies.set(data);
        this.state.set('ready');
      },
      error: (err) => {
        if (this.destroyed || seq !== this.requestSeq) return;
        console.error('Error trayendo películas:', err);
        this.state.set('error');
      }
    });
  }

  clearSearch() {
    this.query.set('');
  }

  /** Writes the query to the URL after a pause; a single pending timer, skipped when already in sync. */
  private scheduleUrlSync(value: string) {
    clearTimeout(this.syncTimer);
    this.syncTimer = undefined;
    if (value === this.urlQuery) return;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = undefined;
      this.urlQuery = value;
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { q: value || null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }, URL_SYNC_DELAY_MS);
  }

  metaText(movie: Movie): string {
    return [this.genresText(movie), this.durationText(movie.lengthMin)].filter(Boolean).join(' · ');
  }
}
