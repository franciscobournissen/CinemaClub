import { TestBed } from '@angular/core/testing';

import { PosterComponent } from './poster';

function render(inputs: Record<string, unknown>) {
  TestBed.configureTestingModule({ imports: [PosterComponent] });
  const fixture = TestBed.createComponent(PosterComponent);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const set = (k: string, v: unknown) => { fixture.componentRef.setInput(k, v); fixture.detectChanges(); };
  return { fixture, el, set };
}

const URL1 = 'https://image.tmdb.org/t/p/w342/a.jpg';

describe('PosterComponent', () => {
  it('renders the image with the required attributes when there is a url', () => {
    const { el } = render({ url: URL1, title: 'Dune' });
    const img = el.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(URL1);
    expect(img.getAttribute('alt')).toBe('Poster de Dune');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(el.querySelector('svg')).toBeNull();
  });

  it.each([[null], [undefined], ['']])('renders the placeholder when url is %j', url => {
    const { el } = render({ url, title: 'Dune' });
    expect(el.querySelector('img')).toBeNull();
    const ph = el.querySelector('svg[role="img"]')!;
    expect(ph.getAttribute('aria-label')).toBe('Sin poster disponible para Dune');
  });

  it('switches to the placeholder when the image fails', () => {
    const { el, fixture } = render({ url: URL1, title: 'Dune' });
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('svg[role="img"]')!.getAttribute('aria-label')).toBe('Sin poster disponible para Dune');
  });

  it('tries the image again when the url changes after an error', () => {
    const { el, fixture, set } = render({ url: URL1, title: 'Dune' });
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const other = 'https://image.tmdb.org/t/p/w342/b.jpg';
    set('url', other);
    expect(el.querySelector('img')!.getAttribute('src')).toBe(other);
    expect(el.querySelector('svg')).toBeNull();
  });

  it('updates the texts when the title changes', () => {
    const { el, set } = render({ url: null, title: 'Dune' });
    set('title', 'Alien');
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe('Sin poster disponible para Alien');
  });

  it('defaults to size md and reflects the size on the host', () => {
    const { el, set } = render({ url: null, title: 'X' });
    const box = el.querySelector('.poster')!;
    expect(box.classList.contains('poster-md')).toBe(true);
    set('size', 'sm');
    expect(box.classList.contains('poster-sm')).toBe(true);
    expect(box.classList.contains('poster-md')).toBe(false);
    set('size', 'lg');
    expect(box.classList.contains('poster-lg')).toBe(true);
    set('size', 'xl');
    expect(box.classList.contains('poster-xl')).toBe(true);
    expect(box.classList.contains('poster-lg')).toBe(false);
  });

  it('supports a fill size that stretches the poster to its container', () => {
    const { el, set } = render({ url: null, title: 'X' });
    set('size', 'fill');
    expect(el.querySelector('.poster')!.classList.contains('poster-fill')).toBe(true);
    expect(el.classList.contains('fill')).toBe(true);
    set('size', 'md');
    expect(el.classList.contains('fill')).toBe(false);
  });
});
