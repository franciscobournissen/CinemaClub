import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Movie, MovieImpact, NewMovie, PosterBackfillResult } from '../models/movie.model';

@Injectable({
  providedIn: 'root'
})
export class MovieService {
  
  private http = inject(HttpClient);
  
  private apiUrl = `${environment.apiUrl}/movies`;

  getMovies(): Observable<Movie[]> {
    return this.http.get<Movie[]>(this.apiUrl);
  }

  getMovie(id: number): Observable<Movie> {
    return this.http.get<Movie>(`${this.apiUrl}/${id}`);
  }

  createMovie(movie: NewMovie): Observable<Movie> {
    return this.http.post<Movie>(this.apiUrl, movie);
  }

  updateMovie(id: number, movie: NewMovie): Observable<Movie> {
    return this.http.put<Movie>(`${this.apiUrl}/${id}`, movie);
  }

  getImpact(id: number): Observable<MovieImpact> {
    return this.http.get<MovieImpact>(`${this.apiUrl}/${id}/impact`);
  }

  refreshPoster(id: number): Observable<Movie> {
    return this.http.post<Movie>(`${this.apiUrl}/${id}/poster/refresh`, null);
  }

  backfillPosters(): Observable<PosterBackfillResult> {
    return this.http.post<PosterBackfillResult>(`${this.apiUrl}/posters/backfill`, null);
  }

  deleteMovie(id: number): Observable<Movie> {
    return this.http.delete<Movie>(`${this.apiUrl}/${id}`);
  }
}