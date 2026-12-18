import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Movie, MovieImpact, NewMovie } from '../models/movie.model';

@Injectable({
  providedIn: 'root'
})
export class MovieService {
  
  private http = inject(HttpClient);
  
  private apiUrl = `${environment.apiUrl}/movies`;

  getMovies(): Observable<Movie[]> {
    return this.http.get<Movie[]>(this.apiUrl);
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

  deleteMovie(id: number): Observable<Movie> {
    return this.http.delete<Movie>(`${this.apiUrl}/${id}`);
  }
}