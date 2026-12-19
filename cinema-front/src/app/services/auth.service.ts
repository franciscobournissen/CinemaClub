import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest } from '../models/auth.model';

export const SESSION_KEY = 'cinema.session';

function isExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return false; // not decodable: let the server decide
  }
}

function loadSession(): AuthResponse | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const s = JSON.parse(raw) as Partial<AuthResponse> | null;
    const valid = !!s && typeof s.token === 'string' && typeof s.userId === 'number'
      && typeof s.name === 'string' && typeof s.email === 'string'
      && (s.role === 'ADMIN' || s.role === 'CLIENT');
    if (!valid || isExpired(s!.token!)) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s as AuthResponse;
  } catch {
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private baseUrl = `${environment.apiUrl}/auth`;

  private session = signal<AuthResponse | null>(loadSession());

  readonly user = this.session.asReadonly();
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.session()?.role === 'ADMIN');

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/login`, request)
      .pipe(tap(res => this.store(res)));
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/register`, request)
      .pipe(tap(res => this.store(res)));
  }

  /** `true` flags an expired session; `'password-changed'` flags that the user's own password was just changed. */
  logout(reason: boolean | 'password-changed' = false): void {
    this.session.set(null);
    localStorage.removeItem(SESSION_KEY);
    const queryParams = reason === 'password-changed' ? { passwordChanged: 1 } : reason ? { expired: 1 } : null;
    this.router.navigate(['/login'], queryParams ? { queryParams } : {});
  }

  private store(res: AuthResponse): void {
    this.session.set(res);
    localStorage.setItem(SESSION_KEY, JSON.stringify(res));
  }
}
