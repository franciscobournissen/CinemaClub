import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ClientLayoutComponent } from './client-layout';
import { SESSION_KEY } from '../../services/auth.service';

function render(role: 'ADMIN' | 'CLIENT' | null): HTMLElement {
  localStorage.clear();
  if (role) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(
      { token: 't', userId: 1, name: 'Ana', email: 'a@a.com', role }));
  }
  TestBed.configureTestingModule({
    imports: [ClientLayoutComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
  });
  const fixture = TestBed.createComponent(ClientLayoutComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ClientLayoutComponent', () => {
  it('renders brand and login/register buttons when anonymous', () => {
    const el = render(null);
    expect(el.textContent).toContain('Cine Astral');
    expect(el.textContent).toContain('Ingresar');
    expect(el.textContent).toContain('Registrarse');
    expect(el.textContent).not.toContain('Salir');
  });

  it('shows the session name and no admin link for a client', () => {
    const el = render('CLIENT');
    expect(el.textContent).toContain('Ana');
    expect(el.textContent).toContain('Salir');
    expect(el.textContent).not.toContain('Panel de administración');
  });

  it('shows the admin link for an admin', () => {
    expect(render('ADMIN').textContent).toContain('Panel de administración');
  });
});
