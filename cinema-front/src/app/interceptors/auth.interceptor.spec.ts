import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { authInterceptor } from './auth.interceptor';
import { AuthService, SESSION_KEY } from '../services/auth.service';
import { environment } from '../../environments/environment';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;
  let auth: AuthService;

  function setup(loggedIn: boolean) {
    localStorage.clear();
    if (loggedIn) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(
        { token: 'tok', userId: 1, name: 'Ana', email: 'a@a.com', role: 'CLIENT' }));
    }
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  }

  it('adds the bearer header to api calls', () => {
    setup(true);
    http.get(`${environment.apiUrl}/tickets/user/1`).subscribe();
    const req = ctrl.expectOne(`${environment.apiUrl}/tickets/user/1`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush([]);
  });

  it('does not add the header to auth endpoints', () => {
    setup(true);
    http.post(`${environment.apiUrl}/auth/login`, {}).subscribe();
    const req = ctrl.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('does not add the header to other origins', () => {
    setup(true);
    http.get('https://example.com/data').subscribe();
    const req = ctrl.expectOne('https://example.com/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('does not add the header when anonymous', () => {
    setup(false);
    http.get(`${environment.apiUrl}/movies`).subscribe();
    const req = ctrl.expectOne(`${environment.apiUrl}/movies`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
  });

  it('logs out and redirects on 401 with a session', () => {
    setup(true);
    http.get(`${environment.apiUrl}/users`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/users`).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: 1 } });
  });

  it('does not log out on 401 from auth endpoints', () => {
    setup(true);
    http.post(`${environment.apiUrl}/auth/login`, {}).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/auth/login`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not log out on 403', () => {
    setup(true);
    http.get(`${environment.apiUrl}/users`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/users`).flush(null, { status: 403, statusText: 'Forbidden' });
    expect(auth.isLoggedIn()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });
});
