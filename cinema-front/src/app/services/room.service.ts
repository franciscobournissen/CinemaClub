import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CinemaRoom } from '../models/cinema-room.model';

@Injectable({
  providedIn: 'root'
})
export class RoomService {

  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/rooms`;

  getRooms(): Observable<CinemaRoom[]> {
    return this.http.get<CinemaRoom[]>(this.apiUrl);
  }
}
