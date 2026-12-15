import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { RoomService } from './room.service';
import { environment } from '../../environments/environment';

describe('RoomService', () => {
  it('getRooms requests GET /rooms', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(RoomService);
    const http = TestBed.inject(HttpTestingController);
    let result: unknown;
    service.getRooms().subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/rooms`);
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, name: 'A', totalRows: 8, totalCols: 10 }]);
    expect(result).toEqual([{ id: 1, name: 'A', totalRows: 8, totalCols: 10 }]);
    http.verify();
  });
});
