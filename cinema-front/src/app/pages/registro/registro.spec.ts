import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { provideRouter } from '@angular/router';

import { RegistroComponent } from './registro';
import { AuthService } from '../../services/auth.service';

function setup() {
  const register = vi.fn();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: { register } }]
  });
  const fixture = TestBed.createComponent(RegistroComponent);
  fixture.detectChanges();
  return { fixture, cmp: fixture.componentInstance, register, el: fixture.nativeElement as HTMLElement };
}

async function type(fixture: ReturnType<typeof setup>['fixture'], id: string, value: string) {
  const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#' + id)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('RegistroComponent DOM', () => {
  it('renders the fields and keeps submit disabled until valid', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    fixture.detectChanges();
    const btn = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    ['name', 'email', 'password'].forEach(id => expect(el.querySelector('#' + id)).not.toBeNull());
    expect(btn.disabled).toBe(true);
    await type(fixture, 'name', 'Ana');
    await type(fixture, 'email', 'a@b.com');
    expect(btn.disabled).toBe(true);
    await type(fixture, 'password', 'secreto');
    expect(btn.disabled).toBe(false);
  });

  it('renders the backend error text', async () => {
    const { fixture, el, register } = setup();
    const res$ = new Subject<never>();
    register.mockReturnValue(res$);
    await type(fixture, 'name', 'Ana');
    await type(fixture, 'email', 'a@b.com');
    await type(fixture, 'password', 'secreto');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    res$.error(new HttpErrorResponse({ status: 409, error: { error: 'El email ya está registrado', status: 409, timestamp: 't' } }));
    fixture.detectChanges();
    expect(el.querySelector('.alert-error')!.textContent).toContain('El email ya está registrado');
  });

  it('ignores a second submit while loading', () => {
    const { cmp, register } = setup();
    register.mockReturnValue(new Subject());
    cmp.submit();
    cmp.submit();
    expect(register).toHaveBeenCalledTimes(1);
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
  it('uses the centred header and footer treatment and the infinitive submit label', () => {
    const { el } = setup();
    const header = el.querySelector('.auth-header')!;
    expect(header.querySelector('h1.auth-brand')).not.toBeNull();
    expect(header.querySelector('.page-subtitle')!.textContent!.trim()).toBe('Creá tu cuenta');
    expect(el.querySelector('.auth-footer a')!.getAttribute('href')).toBe('/login');
    expect(el.querySelector('button[type=submit]')!.textContent!.trim()).toBe('Registrarse');
  });
});
