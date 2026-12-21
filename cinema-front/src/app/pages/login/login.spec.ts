import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { LoginComponent } from './login';
import { AuthService } from '../../services/auth.service';

function setup(query: Record<string, string> = {}) {
  const login = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { login } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }
    ]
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

  it('shows no notice by default', () => {
    const { el } = setup();
    expect(el.querySelector('.alert')).toBeNull();
  });

  it('keeps the plain expiry notice for ?expired=1', () => {
    const { el } = setup({ expired: '1' });
    const alerts = el.querySelectorAll('.alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent!.trim()).toBe('Tu sesión venció. Ingresá de nuevo.');
  });

  it('shows the password-changed notice for ?passwordChanged=1 and not the expiry one', () => {
    const { el } = setup({ passwordChanged: '1' });
    const alerts = el.querySelectorAll('.alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent!.trim()).toBe('Cambiaste tu contraseña. Ingresá de nuevo.');
    expect(el.textContent).not.toContain('Tu sesión venció');
  });

  it('clears the password-changed notice after a failed login', async () => {
    const { fixture, el, login } = setup({ passwordChanged: '1' });
    const res$ = new Subject<never>();
    login.mockReturnValue(res$);
    await type(fixture, 'email', 'a@b.com');
    await type(fixture, 'password', 'mala');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    res$.error(new HttpErrorResponse({ status: 401, error: { error: 'Credenciales inválidas', status: 401, timestamp: 't' } }));
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Cambiaste tu contraseña');
    expect(el.querySelector('.alert-error')!.textContent).toContain('Credenciales inválidas');
  });
});

describe('auth card brand logo', () => {
  it('renders the decorative 56x56 logo-mark inside the «Cine Astral» heading', () => {
    const { el } = setup();
    const h1 = el.querySelector('h1.auth-brand')!;
    const img = h1.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/logo-mark.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('width')).toBe('56');
    expect(img.getAttribute('height')).toBe('56');
    expect(h1.textContent!.trim()).toBe('Cine Astral');
  });
});

describe('auth card layout', () => {
  it('uses the centred header and footer treatment', () => {
    const { el } = setup();
    const header = el.querySelector('.auth-header')!;
    expect(header.querySelector('h1.auth-brand')).not.toBeNull();
    expect(header.querySelector('.page-subtitle')!.textContent!.trim()).toBe('Ingresá a tu cuenta');
    expect(el.querySelector('.auth-footer a')!.getAttribute('href')).toBe('/registro');
    expect(el.querySelector('button[type=submit]')!.textContent!.trim()).toBe('Ingresar');
  });
});
