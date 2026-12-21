import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { CuentaComponent } from './cuenta';
import { AuthService, SESSION_KEY } from '../../services/auth.service';

function render(role: 'ADMIN' | 'CLIENT'): HTMLElement {
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify(
    { token: 't', userId: 1, name: 'Ana', email: 'ana@mail.com', role }));
  TestBed.configureTestingModule({
    imports: [CuentaComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
  });
  const fixture = TestBed.createComponent(CuentaComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('CuentaComponent', () => {
  it('renders the title, avatar initial, name, email and client role', () => {
    const el = render('CLIENT');
    expect(el.querySelector('h1.page-title')!.textContent!.trim()).toBe('Tu cuenta');
    expect(el.querySelector('.card .user-avatar')!.textContent!.trim()).toBe('A');
    expect(el.textContent).toContain('Ana');
    expect(el.textContent).toContain('ana@mail.com');
    expect(el.textContent).toContain('Cliente');
    expect(el.textContent).not.toContain('Administrador');
  });

  it('shows the administrator role and the admin link only for admins', () => {
    const admin = render('ADMIN');
    expect(admin.textContent).toContain('Administrador');
    const link = admin.querySelector('a.btn[href="/admin"]')!;
    expect(link.textContent!.trim()).toBe('Panel de administración');
  });

  it('has no admin link for clients', () => {
    expect(render('CLIENT').querySelector('a[href="/admin"]')).toBeNull();
  });

  it('calls logout when «Salir» is clicked', () => {
    const el = render('CLIENT');
    const logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent!.trim() === 'Salir')!;
    btn.click();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('gives «Salir» the secondary style and the admin link the primary style', () => {
    const admin = render('ADMIN');
    expect(admin.querySelector('a[href="/admin"]')!.classList.contains('btn-primary')).toBe(true);
    const logout = Array.from(admin.querySelectorAll('button')).find(b => b.textContent!.trim() === 'Salir')!;
    expect(logout.classList.contains('btn-secondary')).toBe(true);
    expect(logout.classList.contains('btn-primary')).toBe(false);
  });

  it('wraps the page in a section', () => {
    expect(render('CLIENT').querySelector('section > h1.page-title')).not.toBeNull();
  });
});
