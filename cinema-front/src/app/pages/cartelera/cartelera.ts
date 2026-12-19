import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MovieService } from '../../services/movie.service';
import { FunctionService } from '../../services/function.service';
import { Movie } from '../../models/movie.model';
import { formatGenres } from '../../utils/genres';
import { CinemaFunction } from '../../models/cinema-function.model';
import { NOW, isUpcoming } from '../../utils/function-time';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';
import { PricePipe } from '../../pipes/price.pipe';
import { PosterComponent } from '../../shared/poster/poster';

@Component({
  selector: 'app-cartelera',
  standalone: true,
  imports: [DatePipe, RouterLink, RoomLabelPipe, PricePipe, PosterComponent],
  templateUrl: './cartelera.html',
  styleUrls: ['./cartelera.css']
})
export class CarteleraComponent implements OnInit {

  readonly genresText = formatGenres;
  movies = signal<Movie[]>([]);
  selectedMovieId = signal<number | null>(null);
  selectedMovieTitle = signal<string | null>(null);
  selectedMoviePoster = signal<string | null>(null);
  movieFunctions = signal<CinemaFunction[]>([]);
  loadingFunctions = signal(false);

  private movieService = inject(MovieService);
  private functionService = inject(FunctionService);
  private now = inject(NOW);

  ngOnInit() {
    this.movieService.getMovies().subscribe({
      next: (data) => this.movies.set(data),
      error: (err) => console.error('Error trayendo películas:', err)
    });
  }

  loadFunctionsForMovie(movie: Movie) {
    this.selectedMovieId.set(movie.id);
    this.selectedMovieTitle.set(movie.title);
    this.selectedMoviePoster.set(movie.posterUrl ?? null);
    this.loadingFunctions.set(true);

    this.functionService.getAllFunctions().subscribe({
      next: (allFunctions) => {
        const filtered = allFunctions.filter(f => f.movie.id === movie.id && isUpcoming(f.startTime, this.now()));
        this.movieFunctions.set(filtered);
        this.loadingFunctions.set(false);
      },
      error: (err) => {
        console.error('Error trayendo funciones:', err);
        this.loadingFunctions.set(false);
      }
    });
  }
}
