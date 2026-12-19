import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { BuyManyRequest, BuyManyResponse, TicketRequest, TicketResponse, PurchasedTicket, SalesSummary } from '../models/ticket.model';

@Injectable({
  providedIn: 'root'
})
export class TicketService {

  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/tickets`;

  buyTicket(request: TicketRequest): Observable<PurchasedTicket> {
    return this.http.post<PurchasedTicket>(`${this.apiUrl}/buy`, request);
  }

  buyTickets(request: BuyManyRequest): Observable<BuyManyResponse> {
    return this.http.post<BuyManyResponse>(`${this.apiUrl}/buy-many`, request);
  }

  getTicketsByUser(userId: number): Observable<TicketResponse[]> {
    return this.http.get<TicketResponse[]>(`${this.apiUrl}/user/${userId}`);
  }

  getSalesSummary(): Observable<SalesSummary> {
    return this.http.get<SalesSummary>(`${this.apiUrl}/summary`);
  }
}
