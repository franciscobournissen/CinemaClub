import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { TicketService } from './ticket.service';
import { environment } from '../../environments/environment';

describe('TicketService', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { service: TestBed.inject(TicketService), http: TestBed.inject(HttpTestingController) };
  }

  it('buyTickets POSTs /tickets/buy-many with the body and returns the response', () => {
    const { service, http } = setup();
    const body = { userId: 1, functionId: 2, seats: [{ rowNumber: 1, colNumber: 2 }, { rowNumber: 1, colNumber: 3 }] };
    const res = { tickets: [{ ticketId: 1, rowNumber: 1, colNumber: 2, pricePaid: 3500 }], totalPaid: 3500 };
    let result: unknown;
    service.buyTickets(body).subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/tickets/buy-many`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(res);
    expect(result).toEqual(res);
    http.verify();
  });

  it('buyTicket still POSTs /tickets/buy', () => {
    const { service, http } = setup();
    service.buyTicket({ userId: 1, functionId: 2, rowNumber: 1, colNumber: 2 }).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/tickets/buy`);
    expect(req.request.method).toBe('POST');
    req.flush({});
    http.verify();
  });

  it('getTicketsByUser GETs /tickets/user/{id}', () => {
    const { service, http } = setup();
    service.getTicketsByUser(5).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/tickets/user/5`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
    http.verify();
  });
});
