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
});
