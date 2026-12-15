import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';

import { adminGuard, authGuard, guestGuard } from './auth.guards';
import { SESSION_KEY } from '../services/auth.service';

function run(guard: CanActivateFn, role: 'ADMIN' | 'CLIENT' | null, url = '/tickets?functionId=2') {
  localStorage.clear();
  if (role) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(
      { token: 't', userId: 1, name: 'N', email: 'e@e.com', role }));
  }
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
  });
  const result = TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
  const router = TestBed.inject(Router);
  return result instanceof UrlTree ? router.serializeUrl(result) : result;
}

describe('guards', () => {
  it('authGuard redirects anonymous to login with returnUrl', () => {
    expect(run(authGuard, null)).toBe('/login?returnUrl=%2Ftickets%3FfunctionId%3D2');
  });

  it('authGuard lets logged users through', () => {
    expect(run(authGuard, 'CLIENT')).toBe(true);
  });

  it('adminGuard lets admin through', () => {
    expect(run(adminGuard, 'ADMIN', '/admin')).toBe(true);
  });

  it('adminGuard redirects a client to home', () => {
    expect(run(adminGuard, 'CLIENT', '/admin')).toBe('/');
  });

  it('adminGuard redirects anonymous to login', () => {
    expect(run(adminGuard, null, '/admin')).toBe('/login?returnUrl=%2Fadmin');
  });

  it('guestGuard allows anonymous', () => {
    expect(run(guestGuard, null, '/login')).toBe(true);
  });

  it('guestGuard sends admin to /admin and client to /', () => {
    expect(run(guestGuard, 'ADMIN', '/login')).toBe('/admin');
    TestBed.resetTestingModule();
    expect(run(guestGuard, 'CLIENT', '/login')).toBe('/');
  });
});
