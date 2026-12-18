import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CinemaFunction, FunctionImpact } from '../models/cinema-function.model';
import { FunctionCheckRequest, FunctionCheckResponse, FunctionUpdateRequest, NewFunction } from '../models/function-check.model';
import { OccupiedSeat } from '../models/ticket.model';

@Injectable({
  providedIn: 'root'
})
export class FunctionService {
  
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/functions`;

  getAllFunctions(): Observable<CinemaFunction[]> {
    return this.http.get<CinemaFunction[]>(this.apiUrl);
  }

  getOccupiedSeats(functionId: number): Observable<OccupiedSeat[]> {
    return this.http.get<OccupiedSeat[]>(`${this.apiUrl}/${functionId}/occupied-seats`);
  }

  checkFunction(req: FunctionCheckRequest): Observable<FunctionCheckResponse> {
    return this.http.post<FunctionCheckResponse>(`${this.apiUrl}/check`, req);
  }

  createFunction(movieId: number, roomId: number, body: NewFunction): Observable<CinemaFunction> {
    return this.http.post<CinemaFunction>(`${this.apiUrl}/movie/${movieId}/room/${roomId}`, body);
  }

  updateFunction(id: number, req: FunctionUpdateRequest): Observable<CinemaFunction> {
    return this.http.put<CinemaFunction>(`${this.apiUrl}/${id}`, req);
  }

  getImpact(id: number): Observable<FunctionImpact> {
    return this.http.get<FunctionImpact>(`${this.apiUrl}/${id}/impact`);
  }

  deleteFunction(id: number): Observable<CinemaFunction> {
    return this.http.delete<CinemaFunction>(`${this.apiUrl}/${id}`);
  }
}
