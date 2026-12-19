import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Movie } from '../../models/movie.model';
import { formatGenres } from '../../utils/genres';

@Component({
  selector: 'app-dashboard-movies',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard-movies.html',
  styleUrls: ['./dashboard-movies.css']
})
export class DashboardMoviesComponent {
  readonly genresText = formatGenres;
  movies = input.required<Movie[]>();
  loading = input.required<boolean>();
  /** Room labels per movie id, built by the parent from upcoming functions. */
  roomsByMovie = input.required<Map<number, string[]>>();

  roomsText(movieId: number): string {
    return this.roomsByMovie().get(movieId)?.join(', ') ?? 'Sin funciones próximas';
  }
}
