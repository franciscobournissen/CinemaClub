import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CinemaFunction } from '../models/cinema-function.model';

@Injectable({
  providedIn: 'root'
})
export class FunctionService {
  
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8080/api/functions';

  getAllFunctions(): Observable<CinemaFunction[]> {
    return this.http.get<CinemaFunction[]>(this.apiUrl);
  }
}