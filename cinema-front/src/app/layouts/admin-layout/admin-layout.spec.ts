import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AdminLayoutComponent } from './admin-layout';
import { SESSION_KEY } from '../../services/auth.service';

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
