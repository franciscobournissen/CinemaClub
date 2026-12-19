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

  it.each([null, 'CLIENT'] as const)('always shows the «Mis tickets» link (%s)', role => {
    const el = render(role);
    const link = Array.from(el.querySelectorAll('a.topnav-link')).find(a => a.textContent!.includes('Mis tickets'))!;
    expect(link.getAttribute('href')).toBe('/mis-tickets');
    expect(link.querySelector('svg.icon')).not.toBeNull();
  });

  it('keeps Cartelera and Comprar entradas links', () => {
    const el = render(null);
    const hrefs = Array.from(el.querySelectorAll('a.topnav-link')).map(a => a.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['/', '/tickets', '/mis-tickets']));
  });

  it.each([null, 'ADMIN'] as const)('shows a footer link to /creditos (%s)', role => {
    const el = render(role);
    const link = el.querySelector('footer a')!;
    expect(link.textContent!.trim()).toBe('Créditos');
    expect(link.getAttribute('href')).toBe('/creditos');
  });

  it.each([null, 'ADMIN'] as const)('has a skip link as the first focusable element (%s)', role => {
    const el = render(role);
    const first = el.querySelector('a, button, input, select, textarea, [tabindex]')!;
    expect(first.classList.contains('skip-link')).toBe(true);
    expect(first.getAttribute('href')).toBe('#contenido-principal');
    expect(first.textContent!.trim()).toBe('Saltar al contenido');
  });

  it('marks main as the focusable skip-link target', () => {
    const main = render(null).querySelector('main')!;
    expect(main.id).toBe('contenido-principal');
    expect(main.getAttribute('tabindex')).toBe('-1');
  });
});

describe('ClientLayoutComponent brand logo', () => {
  it('renders the decorative logo-mark next to the «Cine Astral» wordmark', () => {
    const brand = render(null).querySelector('.brand')!;
    const img = brand.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/logo-mark.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('width')).toBe('36');
    expect(img.getAttribute('height')).toBe('36');
    expect(brand.textContent).toContain('Cine Astral');
  });
});
