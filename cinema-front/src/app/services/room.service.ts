import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CinemaRoom, NewRoom, RoomImpact } from '../models/cinema-room.model';

@Injectable({
  providedIn: 'root'
})
export class RoomService {

  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/rooms`;

  getRooms(): Observable<CinemaRoom[]> {
    return this.http.get<CinemaRoom[]>(this.apiUrl);
  }

  createRoom(room: NewRoom): Observable<CinemaRoom> {
    return this.http.post<CinemaRoom>(this.apiUrl, room);
  }

  updateRoom(id: number, room: NewRoom): Observable<CinemaRoom> {
    return this.http.put<CinemaRoom>(`${this.apiUrl}/${id}`, room);
  }

  getImpact(id: number): Observable<RoomImpact> {
    return this.http.get<RoomImpact>(`${this.apiUrl}/${id}/impact`);
  }

  deleteRoom(id: number): Observable<CinemaRoom> {
    return this.http.delete<CinemaRoom>(`${this.apiUrl}/${id}`);
  }
}
