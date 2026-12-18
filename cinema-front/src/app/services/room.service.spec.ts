import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { RoomService } from './room.service';
import { environment } from '../../environments/environment';

describe('RoomService', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { service: TestBed.inject(RoomService), http: TestBed.inject(HttpTestingController) };
  }
  const body = { name: 'A', totalRows: 8, totalCols: 10 };

  it('getRooms requests GET /rooms', () => {
    const { service, http } = setup();
    let result: unknown;
    service.getRooms().subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/rooms`);
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'A', totalRows: 8, totalCols: 10 }]);
    expect(result).toEqual([{ id: 1, name: 'A', totalRows: 8, totalCols: 10 }]);
    http.verify();
  });

  it('createRoom POSTs /rooms with the body', () => {
    const { service, http } = setup();
    service.createRoom(body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/rooms`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({ id: 1, ...body });
    http.verify();
  });

  it('updateRoom PUTs /rooms/:id with the body', () => {
    const { service, http } = setup();
    service.updateRoom(4, body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/rooms/4`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(body);
    req.flush({ id: 4, ...body });
    http.verify();
  });

  it('getImpact GETs /rooms/:id/impact', () => {
    const { service, http } = setup();
    let res: unknown;
    service.getImpact(4).subscribe(r => (res = r));
    const req = http.expectOne(`${environment.apiUrl}/rooms/4/impact`);
    expect(req.request.method).toBe('GET');
    const impact = { functions: 2, upcomingFunctions: 1, ticketsSold: 3, upcomingTicketsSold: 1 };
    req.flush(impact);
    expect(res).toEqual(impact);
    http.verify();
  });

  it('deleteRoom DELETEs /rooms/:id', () => {
    const { service, http } = setup();
    service.deleteRoom(4).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/rooms/4`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ id: 4, ...body });
    http.verify();
  });
});
