import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { ClientLayoutComponent } from './client-layout';
import { SESSION_KEY } from '../../services/auth.service';

function setup(role: 'ADMIN' | 'CLIENT' | null) {
  localStorage.clear();
  if (role) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(
      { token: 't', userId: 1, name: 'Ana', email: 'a@a.com', role }));
  }
  TestBed.configureTestingModule({
    imports: [ClientLayoutComponent],
    providers: [provideRouter([{ path: '**', children: [] }]), provideHttpClient(), provideHttpClientTesting()]
  });
  const fixture = TestBed.createComponent(ClientLayoutComponent);
  fixture.detectChanges();
  return fixture;
}

function render(role: 'ADMIN' | 'CLIENT' | null): HTMLElement {
  return setup(role).nativeElement as HTMLElement;
}

function navLinks(el: HTMLElement): HTMLAnchorElement[] {
  return Array.from(el.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Navegación principal"] a'));
}

function iconSignature(a: Element): string {
  return Array.from(a.querySelectorAll('svg.icon *')).map(n => n.outerHTML).join('');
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
    expect(el.querySelector('.topbar-right')!.textContent).toContain('Ana');
    expect(el.textContent).not.toContain('Panel de administración');
  });

  it('puts «Salir» in the account menu dropdown instead of loose in the top bar', () => {
    const el = render('CLIENT');
    const menu = el.querySelector('.topbar-right app-account-menu')!;
    expect(menu.querySelector('.account-toggle')!.getAttribute('aria-label')).toBe('Cuenta de Ana');
    const salir = Array.from(el.querySelectorAll('button')).filter(b => b.textContent!.trim() === 'Salir');
    expect(salir).toHaveLength(1);
    expect(salir[0].closest('.account-panel')).not.toBeNull();
  });

  it('has no account menu when anonymous', () => {
    expect(render(null).querySelector('app-account-menu .account-toggle')).toBeNull();
  });

  it('shows the admin link in .topbar-right and not in the nav for an admin', () => {
    const el = render('ADMIN');
    const link = Array.from(el.querySelectorAll('.topbar-right a')).find(a => a.textContent!.includes('Panel de administración'))!;
    expect(link.getAttribute('href')).toBe('/admin');
    expect(el.querySelector('nav')!.textContent).not.toContain('Panel de administración');
    expect(el.querySelector('nav a[href="/admin"]')).toBeNull();
  });

  it.each([null, 'CLIENT', 'ADMIN'] as const)('has a single nav with 4 items and distinct icons (%s)', role => {
    const el = render(role);
    expect(el.querySelectorAll('nav').length).toBe(1);
    const links = navLinks(el);
    expect(links.length).toBe(4);
    for (const a of links) {
      const svg = a.querySelector('svg.icon')!;
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    }
    expect(new Set(links.map(iconSignature)).size).toBe(4);
  });

  it('lists Cartelera, tickets and Mis tickets hrefs in order', () => {
    const links = navLinks(render(null));
    expect(links.slice(0, 3).map(a => a.getAttribute('href'))).toEqual(['/', '/tickets', '/mis-tickets']);
    expect(links[0].textContent).toContain('Cartelera');
    expect(links[2].textContent).toContain('Mis tickets');
  });

  it('gives the tickets item both long and short labels', () => {
    const link = navLinks(render(null))[1];
    expect(link.querySelector('.nav-label-long')!.textContent).toBe('Comprar entradas');
    expect(link.querySelector('.nav-label-short')!.textContent).toBe('Entradas');
  });

  it.each(['CLIENT', 'ADMIN'] as const)('has «Cuenta» → /cuenta as the 4th item when logged in (%s)', role => {
    const link = navLinks(render(role))[3];
    expect(link.textContent!.trim()).toBe('Cuenta');
    expect(link.getAttribute('href')).toBe('/cuenta');
  });

  it('has «Ingresar» → /login as the 4th item when logged out', () => {
    const link = navLinks(render(null))[3];
    expect(link.textContent!.trim()).toBe('Ingresar');
    expect(link.getAttribute('href')).toBe('/login');
  });

  it('sets aria-current="page" only on the active item', async () => {
    const fixture = setup('CLIENT');
    await TestBed.inject(Router).navigateByUrl('/mis-tickets');
    fixture.detectChanges();
    const links = navLinks(fixture.nativeElement);
    expect(links.map(a => a.getAttribute('aria-current'))).toEqual([null, null, 'page', null]);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    expect(navLinks(fixture.nativeElement).map(a => a.getAttribute('aria-current'))).toEqual(['page', null, null, null]);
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
    expect(img.getAttribute('width')).toBe('32');
    expect(img.getAttribute('height')).toBe('32');
    expect(brand.textContent).toContain('Cine Astral');
  });
});
