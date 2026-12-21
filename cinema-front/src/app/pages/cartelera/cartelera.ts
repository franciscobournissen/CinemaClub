import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MovieService } from '../../services/movie.service';
import { Movie } from '../../models/movie.model';
import { formatGenres } from '../../utils/genres';
import { formatDuration } from '../../utils/duration';
import { PosterComponent } from '../../shared/poster/poster';

type CarteleraState = 'loading' | 'ready' | 'error';

/** How many placeholder cards reserve the grid's space while the movies load. */
const SKELETON_COUNT = 6;

@Component({
  selector: 'app-cartelera',
  standalone: true,
  imports: [RouterLink, PosterComponent],
  templateUrl: './cartelera.html',
  styleUrls: ['./cartelera.css']
})
export class CarteleraComponent implements OnInit {

  readonly genresText = formatGenres;
  readonly durationText = formatDuration;
  readonly skeletons = Array.from({ length: SKELETON_COUNT }, (_, i) => i);

  movies = signal<Movie[]>([]);
  state = signal<CarteleraState>('loading');

  private movieService = inject(MovieService);
  private destroyRef = inject(DestroyRef);

  /** Guards against a late response of a previous attempt overwriting a newer one. */
  private requestSeq = 0;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => (this.destroyed = true));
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

  metaText(movie: Movie): string {
    return [this.genresText(movie), this.durationText(movie.lengthMin)].filter(Boolean).join(' · ');
  }
}
