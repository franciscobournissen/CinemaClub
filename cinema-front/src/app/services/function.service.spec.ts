import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { FunctionService } from './function.service';
import { environment } from '../../environments/environment';

describe('FunctionService', () => {
  it('getOccupiedSeats requests the occupied seats of the function', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(FunctionService);
    const http = TestBed.inject(HttpTestingController);
    let result: unknown;
    service.getOccupiedSeats(7).subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/functions/7/occupied-seats`);
    expect(req.request.method).toBe('GET');
    req.flush([{ rowNumber: 5, colNumber: 5 }]);
    expect(result).toEqual([{ rowNumber: 5, colNumber: 5 }]);
    http.verify();
  });

  describe('admin operations', () => {
    function setup() {
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      return { service: TestBed.inject(FunctionService), http: TestBed.inject(HttpTestingController) };
    }

    it('checkFunction posts the request to /functions/check', () => {
      const { service, http } = setup();
      const body = { movieId: 1, roomId: 2, startTime: '2026-12-20T20:00:00', price: 4200 };
      let result: unknown;
      service.checkFunction(body).subscribe(r => (result = r));
      const req = http.expectOne(`${environment.apiUrl}/functions/check`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush({ endTime: '2026-12-20T22:30:00', errors: [] });
      expect(result).toEqual({ endTime: '2026-12-20T22:30:00', errors: [] });
      http.verify();
    });

    it('createFunction posts to /functions/movie/{m}/room/{r}', () => {
      const { service, http } = setup();
      service.createFunction(1, 2, { startTime: '2026-12-20T20:00:00', price: 4200 }).subscribe();
      const req = http.expectOne(`${environment.apiUrl}/functions/movie/1/room/2`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ startTime: '2026-12-20T20:00:00', price: 4200 });
      req.flush({});
      http.verify();
    });

    it('checkFunction passes functionId when editing and exposes ticketsSold', () => {
      const { service, http } = setup();
      const body = { movieId: 1, roomId: 2, startTime: '2026-12-20T20:00:00', price: 4200, functionId: 7 };
      let result: unknown;
      service.checkFunction(body).subscribe(r => (result = r));
      const req = http.expectOne(`${environment.apiUrl}/functions/check`);
      expect(req.request.body).toEqual(body);
      req.flush({ endTime: '2026-12-20T22:30:00', errors: [], ticketsSold: 4 });
      expect(result).toEqual({ endTime: '2026-12-20T22:30:00', errors: [], ticketsSold: 4 });
      http.verify();
    });

    it('updateFunction sends PUT /functions/{id} with the body', () => {
      const { service, http } = setup();
      const body = { movieId: 1, roomId: 2, startTime: '2026-12-20T20:00:00', price: 4200 };
      service.updateFunction(7, body).subscribe();
      const req = http.expectOne(`${environment.apiUrl}/functions/7`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(body);
      req.flush({});
      http.verify();
    });

    it('getImpact sends GET /functions/{id}/impact', () => {
      const { service, http } = setup();
      let res: unknown;
      service.getImpact(9).subscribe(r => (res = r));
      const req = http.expectOne(`${environment.apiUrl}/functions/9/impact`);
      expect(req.request.method).toBe('GET');
      req.flush({ ticketsSold: 2, started: false });
      expect(res).toEqual({ ticketsSold: 2, started: false });
      http.verify();
    });

    it('deleteFunction sends DELETE /functions/{id}', () => {
      const { service, http } = setup();
      service.deleteFunction(9).subscribe();
      const req = http.expectOne(`${environment.apiUrl}/functions/9`);
      expect(req.request.method).toBe('DELETE');
      req.flush({});
      http.verify();
    });
  });
});
