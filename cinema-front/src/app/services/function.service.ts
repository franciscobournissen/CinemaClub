import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CinemaFunction } from '../models/cinema-function.model';

@Injectable({
  providedIn: 'root'
})
export class FunctionService {
  
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/functions`;

  getAllFunctions(): Observable<CinemaFunction[]> {
    return this.http.get<CinemaFunction[]>(this.apiUrl);
  }
}