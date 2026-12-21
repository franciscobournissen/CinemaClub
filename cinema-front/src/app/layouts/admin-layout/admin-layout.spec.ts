import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';

import { AdminLayoutComponent } from './admin-layout';
import { AuthService, SESSION_KEY } from '../../services/auth.service';

function render(): HTMLElement {
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify(
    { token: 't', userId: 1, name: 'Francisco', email: 'f@f.com', role: 'ADMIN' }));
  TestBed.configureTestingModule({
    imports: [AdminLayoutComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
  });
  const fixture = TestBed.createComponent(AdminLayoutComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AdminLayoutComponent', () => {
  it('has a skip link as the first focusable element', () => {
    const first = render().querySelector('a, button')!;
    expect(first.classList.contains('skip-link')).toBe(true);
    expect(first.getAttribute('href')).toBe('#contenido-principal');
    expect(first.textContent!.trim()).toBe('Saltar al contenido');
  });

  it('marks main as the focusable skip-link target', () => {
    const main = render().querySelector('main')!;
    expect(main.id).toBe('contenido-principal');
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('shows the admin sections and the session name', () => {
    const el = render();
    const hrefs = Array.from(el.querySelectorAll('nav a')).map(a => a.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['/admin', '/admin/peliculas', '/admin/funciones', '/admin/salas', '/admin/usuarios']));
    expect(el.textContent).toContain('Francisco');
  });

  it('names the first section «Panel» (Spanish, like the rest of the menu)', () => {
    const labels = Array.from(render().querySelectorAll('nav a')).map(a => a.textContent!.trim());
    expect(labels).toEqual(['Panel', 'Películas', 'Funciones', 'Salas', 'Usuarios']);
  });
});

describe('AdminLayoutComponent brand logo', () => {
  it('renders the decorative logo-mark next to the «Cine Astral» wordmark', () => {
    const brand = render().querySelector('.brand')!;
    const img = brand.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/logo-mark.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('width')).toBe('36');
    expect(img.getAttribute('height')).toBe('36');
    expect(brand.textContent).toContain('Cine Astral');
  });
});

@Component({ standalone: true, template: '' })
class BlankComponent {}

describe('AdminLayoutComponent section menu (phones)', () => {
  async function setup(url = '/admin') {
    localStorage.clear();
    localStorage.setItem(SESSION_KEY, JSON.stringify(
      { token: 't', userId: 1, name: 'Francisco', email: 'f@f.com', role: 'ADMIN' }));
    TestBed.configureTestingModule({
      imports: [AdminLayoutComponent],
      providers: [
        provideRouter([
          { path: 'admin', component: BlankComponent },
          { path: 'admin/peliculas', component: BlankComponent },
          { path: 'admin/usuarios', component: BlankComponent }
        ]),
        provideHttpClient(), provideHttpClientTesting()
      ]
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = () => el.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const wrap = () => el.querySelector<HTMLElement>('.nav-wrap')!;
    return { fixture, router, el, toggle, wrap };
  }

  it('shows a collapsed toggle that names the current section instead of a scrolling bar', async () => {
    const { toggle, wrap, el } = await setup('/admin/peliculas');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-controls')).toBe(wrap().id);
    expect(toggle().textContent).toContain('Películas');
    expect(wrap().classList.contains('open')).toBe(false);
    expect(el.querySelector('nav')).not.toBeNull();
  });

  it('opens and closes with the toggle', async () => {
    const { fixture, toggle, wrap } = await setup();
    toggle().click();
    fixture.detectChanges();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(wrap().classList.contains('open')).toBe(true);
    toggle().click();
    fixture.detectChanges();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(wrap().classList.contains('open')).toBe(false);
  });

  it('closes after navigating and shows the new section', async () => {
    const { fixture, router, toggle, wrap } = await setup();
    expect(toggle().textContent).toContain('Panel');
    toggle().click();
    fixture.detectChanges();
    await router.navigateByUrl('/admin/usuarios');
    fixture.detectChanges();
    expect(wrap().classList.contains('open')).toBe(false);
    expect(toggle().textContent).toContain('Usuarios');
  });

  it('closes on Escape returning the focus to the toggle, and on an outside click', async () => {
    const { fixture, toggle, wrap } = await setup();
    toggle().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(wrap().classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(toggle());
    toggle().click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(wrap().classList.contains('open')).toBe(false);
  });
});

describe('AdminLayoutComponent account menu (phones)', () => {
  function setup() {
    localStorage.clear();
    localStorage.setItem(SESSION_KEY, JSON.stringify(
      { token: 't', userId: 1, name: 'Francisco', email: 'f@f.com', role: 'ADMIN' }));
    TestBed.configureTestingModule({
      imports: [AdminLayoutComponent],
      providers: [provideRouter([{ path: 'admin', component: BlankComponent }, { path: 'admin/salas', component: BlankComponent }]),
        provideHttpClient(), provideHttpClientTesting()]
    });
    const logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = () => el.querySelector<HTMLButtonElement>('.account-toggle')!;
    const panel = () => el.querySelector<HTMLElement>('.account-panel')!;
    return { fixture, el, toggle, panel, logout };
  }

  it('shows the avatar and name as a labelled, collapsed account toggle', () => {
    const { toggle, panel } = setup();
    expect(toggle().getAttribute('aria-label')).toBe('Cuenta de Francisco');
    expect(toggle().getAttribute('aria-haspopup')).toBe('menu');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-controls')).toBe(panel().id);
    expect(toggle().querySelector('.user-avatar')!.textContent!.trim()).toBe('F');
    expect(toggle().querySelector('.user-name')!.textContent!.trim()).toBe('Francisco');
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('keeps «Ver cartelera» outside the account menu, next to it', () => {
    const { el, panel } = setup();
    const link = el.querySelector<HTMLAnchorElement>('.topbar-right > a.topbar-link')!;
    expect(link.getAttribute('href')).toBe('/');
    expect(link.textContent).toContain('Ver cartelera');
    expect(panel().textContent).not.toContain('Ver cartelera');
  });

  it('opens with the name and a single action: «Salir»', () => {
    const { fixture, el, toggle, panel } = setup();
    toggle().click();
    fixture.detectChanges();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(panel().classList.contains('open')).toBe(true);
    expect(panel().querySelector('.account-name')!.textContent).toContain('Francisco');
    const items = Array.from(panel().querySelectorAll('[role="menuitem"]'));
    expect(items.map(i => i.textContent!.trim())).toEqual(['Salir']);
    // No second, inline «Salir» left in the top bar.
    const salirButtons = Array.from(el.querySelectorAll('button')).filter(b => b.textContent!.trim() === 'Salir');
    expect(salirButtons).toHaveLength(1);
  });

  it('logs out from the menu and closes it', () => {
    const { fixture, toggle, panel, logout } = setup();
    toggle().click();
    fixture.detectChanges();
    panel().querySelector<HTMLButtonElement>('button[role="menuitem"]')!.click();
    fixture.detectChanges();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('closes on Escape (focus back on the avatar), on an outside click and after navigating', async () => {
    const { fixture, toggle, panel } = setup();
    toggle().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(toggle());
    toggle().click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
    toggle().click();
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/admin/salas');
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('opening one menu closes the other', () => {
    const { fixture, el, toggle, panel } = setup();
    el.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    toggle().click();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(true);
    expect(el.querySelector('.nav-wrap')!.classList.contains('open')).toBe(false);
  });
});
