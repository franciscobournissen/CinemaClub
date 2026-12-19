import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { AuthService, SESSION_KEY } from './auth.service';
import { AuthResponse } from '../models/auth.model';
import { environment } from '../../environments/environment';

const client: AuthResponse = { token: 'abc', userId: 1, name: 'Ana', email: 'a@a.com', role: 'CLIENT' };
const admin: AuthResponse = { ...client, userId: 2, role: 'ADMIN' };

function jwt(exp: number): string {
  return `x.${btoa(JSON.stringify({ exp }))}.y`;
}

function setup() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  return { service: TestBed.inject(AuthService), http: TestBed.inject(HttpTestingController), navigate };
}

describe('AuthService', () => {
  beforeEach(() => localStorage.clear());

  it('login stores and persists the session', () => {
    const { service, http } = setup();
    expect(service.isLoggedIn()).toBe(false);
    service.login({ email: 'a@a.com', password: 'x' }).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush(client);
    expect(service.isLoggedIn()).toBe(true);
    expect(service.isAdmin()).toBe(false);
    expect(service.user()?.name).toBe('Ana');
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual(client);
  });

  it('register stores the session', () => {
    const { service, http } = setup();
    service.register({ name: 'Ana', email: 'a@a.com', password: 'x' }).subscribe();
    http.expectOne(`${environment.apiUrl}/auth/register`).flush(client);
    expect(service.isLoggedIn()).toBe(true);
  });

  it('failed login does not store a session', () => {
    const { service, http } = setup();
    service.login({ email: 'a', password: 'b' }).subscribe({ error: () => undefined });
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({ error: 'x' }, { status: 401, statusText: 'Unauthorized' });
    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('login surfaces the 401 and 429 bodies untouched and stores no session', () => {
    const { service, http } = setup();
    const errors: { status: number; error: unknown }[] = [];
    const attempt = () => service.login({ email: 'a@a.com', password: 'x' })
      .subscribe({ error: (e) => errors.push(e) });
    const wrong = { error: 'Email o contraseña incorrectos.', status: 401, timestamp: 't' };
    const blocked = { error: 'Demasiados intentos fallidos. Probá de nuevo en 15 minutos.', status: 429, timestamp: 't' };
    attempt();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(wrong, { status: 401, statusText: 'Unauthorized' });
    attempt();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(blocked, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '900' } });
    expect(errors.map(e => e.status)).toEqual([401, 429]);
    expect(errors.map(e => e.error)).toEqual([wrong, blocked]);
    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('isAdmin is true for ADMIN role', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(admin));
    const { service } = setup();
    expect(service.isAdmin()).toBe(true);
  });

  it('restores a stored session', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(client));
    const { service } = setup();
    expect(service.token()).toBe('abc');
  });

  it('logout clears session and navigates to /login', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(client));
    const { service, navigate } = setup();
    service.logout();
    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], {});
  });

  it('logout(true) flags the expired session', () => {
    const { service, navigate } = setup();
    service.logout(true);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: 1 } });
  });

  it("logout('password-changed') clears the session and flags the password change only", () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(admin));
    const { service, navigate } = setup();
    service.logout('password-changed');
    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { passwordChanged: 1 } });
  });

  it('logout(false) behaves like a plain logout', () => {
    const { service, navigate } = setup();
    service.logout(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], {});
  });

  it('ignores corrupted stored session', () => {
    localStorage.setItem(SESSION_KEY, '{not json');
    const { service } = setup();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('ignores stored session with invalid shape', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'a' }));
    const { service } = setup();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('drops a stored session whose token is expired', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ ...client, token: jwt(Math.floor(Date.now() / 1000) - 60) }));
    const { service } = setup();
    expect(service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('keeps a stored session whose token is still valid', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ ...client, token: jwt(Math.floor(Date.now() / 1000) + 600) }));
    const { service } = setup();
    expect(service.isLoggedIn()).toBe(true);
  });
});
