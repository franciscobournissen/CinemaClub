import { TestBed } from '@angular/core/testing';

import { CreditosComponent } from './creditos';

describe('CreditosComponent', () => {
  function render() {
    TestBed.configureTestingModule({ imports: [CreditosComponent] });
    const fixture = TestBed.createComponent(CreditosComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the title and the Spanish explanation', () => {
    const el = render();
    expect(el.querySelector('h1')!.textContent).toContain('Créditos');
    expect(el.textContent).toContain('Los posters de las películas provienen de TMDB.');
  });

  it('shows the exact TMDB notice', () => {
    expect(render().textContent).toContain('This product uses the TMDB API but is not endorsed or certified by TMDB.');
  });

  it('marks the English attribution paragraph with lang="en" and keeps it verbatim', () => {
    const p = render().querySelector('p.tmdb-notice')!;
    expect(p.getAttribute('lang')).toBe('en');
    expect(p.textContent!.trim()).toBe('This product uses the TMDB API but is not endorsed or certified by TMDB.');
  });

  it('shows the official logo', () => {
    const img = render().querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/tmdb-logo.svg');
    expect(img.getAttribute('alt')).toBe('TMDB');
  });

  it('links to themoviedb.org safely in a new tab', () => {
    const a = render().querySelector('a[href="https://www.themoviedb.org"]')!;
    expect(a).not.toBeNull();
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
