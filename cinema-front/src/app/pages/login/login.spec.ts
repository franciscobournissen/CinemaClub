import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { provideRouter } from '@angular/router';

import { LoginComponent } from './login';
import { AuthService } from '../../services/auth.service';

function setup() {
  const login = vi.fn();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: { login } }]
  });
  const fixture = TestBed.createComponent(LoginComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, cmp: fixture.componentInstance, login, el };
}

async function type(fixture: ReturnType<typeof setup>['fixture'], id: string, value: string) {
  const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#' + id)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('LoginComponent DOM', () => {
  it('renders the fields and keeps submit disabled until valid', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    fixture.detectChanges();
    const btn = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(el.querySelector('#email')).not.toBeNull();
    expect(el.querySelector('#password')).not.toBeNull();
    expect(btn.disabled).toBe(true);
    await type(fixture, 'email', 'a@b.com');
    expect(btn.disabled).toBe(true);
    await type(fixture, 'password', 'secreto');
    expect(btn.disabled).toBe(false);
  });

  it('renders the backend error text', async () => {
    const { fixture, el, login } = setup();
    const res$ = new Subject<never>();
    login.mockReturnValue(res$);
    await type(fixture, 'email', 'a@b.com');
    await type(fixture, 'password', 'mala');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    res$.error(new HttpErrorResponse({ status: 401, error: { error: 'Credenciales inválidas', status: 401, timestamp: 't' } }));
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')!.textContent).toContain('Credenciales inválidas');
  });

  it('shows the 401 message for wrong credentials and the exact server text on 429', async () => {
    const { fixture, el, login } = setup();
    const wrong$ = new Subject<never>();
    login.mockReturnValueOnce(wrong$);
    await type(fixture, 'email', 'a@b.com');
    await type(fixture, 'password', 'mala');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    wrong$.error(new HttpErrorResponse({ status: 401, error: { error: 'Email o contraseña incorrectos.', status: 401, timestamp: 't' } }));
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')!.textContent!.trim()).toBe('Email o contraseña incorrectos.');

    const blocked$ = new Subject<never>();
    login.mockReturnValueOnce(blocked$);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const message = 'Demasiados intentos fallidos. Probá de nuevo en 15 minutos.';
    blocked$.error(new HttpErrorResponse({ status: 429, error: { error: message, status: 429, timestamp: 't' } }));
    fixture.detectChanges();
    const text = el.querySelector('.alert-error')!.textContent!.trim();
    expect(text).toBe(message);
    expect(text).not.toContain('incorrectos');
  });

  it('falls back to the generic message when the error has no readable body', async () => {
    const { fixture, el, login } = setup();
    const res$ = new Subject<never>();
    login.mockReturnValue(res$);
    await type(fixture, 'email', 'a@b.com');
    await type(fixture, 'password', 'mala');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    res$.error(new HttpErrorResponse({ status: 429, error: null }));
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')!.textContent).toContain('No se pudo iniciar sesión. Probá de nuevo.');
  });

  it('ignores a second submit while loading', () => {
    const { cmp, login } = setup();
    login.mockReturnValue(new Subject());
    cmp.submit();
    cmp.submit();
    expect(login).toHaveBeenCalledTimes(1);
  });
});
