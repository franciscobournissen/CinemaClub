import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Movie, NewMovie } from '../models/movie.model';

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

  deleteMovie(id: number): Observable<Movie> {
    return this.http.delete<Movie>(`${this.apiUrl}/${id}`);
  }
}