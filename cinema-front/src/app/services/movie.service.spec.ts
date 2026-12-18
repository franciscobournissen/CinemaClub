import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { MovieService } from './movie.service';
import { environment } from '../../environments/environment';

describe('MovieService', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    return { service: TestBed.inject(MovieService), http: TestBed.inject(HttpTestingController) };
  }

  it('getMovies still GETs /movies', () => {
    const { service, http } = setup();
    service.getMovies().subscribe();
    const req = http.expectOne(`${environment.apiUrl}/movies`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
    http.verify();
  });

  it('createMovie POSTs the payload to /movies', () => {
    const { service, http } = setup();
    let result: unknown;
    const payload = { title: 'Dune', genres: ['Ciencia ficción', 'Aventura'], lengthMin: 155 };
    service.createMovie(payload).subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/movies`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ id: 1, ...payload, classification: 'ATP' });
    expect(result).toEqual({ id: 1, ...payload, classification: 'ATP' });
    http.verify();
  });

  it('updateMovie PUTs the payload to /movies/{id}', () => {
    const { service, http } = setup();
    let result: unknown;
    const payload = { title: 'Dune', genres: ['Aventura'], lengthMin: 156, classification: '+13', description: 'Arena' };
    service.updateMovie(7, payload).subscribe(r => (result = r));
    const req = http.expectOne(`${environment.apiUrl}/movies/7`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush({ id: 7, ...payload });
    expect(result).toEqual({ id: 7, ...payload });
    http.verify();
  });

  it('getImpact GETs /movies/{id}/impact', () => {
    const { service, http } = setup();
    let res: unknown;
    service.getImpact(5).subscribe(r => (res = r));
    const req = http.expectOne(`${environment.apiUrl}/movies/5/impact`);
    expect(req.request.method).toBe('GET');
    const body = { functions: 2, upcomingFunctions: 1, ticketsSold: 3, upcomingTicketsSold: 1 };
    req.flush(body);
    expect(res).toEqual(body);
    http.verify();
  });

  it('deleteMovie DELETEs /movies/{id}', () => {
    const { service, http } = setup();
    service.deleteMovie(5).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/movies/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ id: 5 });
    http.verify();
  });
});
