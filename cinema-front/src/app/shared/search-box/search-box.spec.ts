import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SearchBoxComponent } from './search-box';

@Component({
  standalone: true,
  imports: [SearchBoxComponent],
  template: `<app-search-box label="Buscar película" placeholder="Buscá por título" [(value)]="query" [resultCount]="count()" />`
})
class HostComponent {
  query = signal('');
  count = signal<number | null>(null);
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = () => el.querySelector<HTMLInputElement>('input')!;
  const type = (v: string) => {
    input().value = v;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const clear = () => el.querySelector<HTMLButtonElement>('.search-clear');
  const status = () => el.querySelector('[role="status"]')!.textContent!.trim();
  return { fixture, host: fixture.componentInstance, el, input, type, clear, status };
}

describe('SearchBoxComponent', () => {
  it('renders a labelled search input inside a search landmark', () => {
    const { el, input } = setup();
    expect(el.querySelector('[role="search"]')).not.toBeNull();
    expect(input().type).toBe('search');
    expect(input().placeholder).toBe('Buscá por título');
    const label = el.querySelector<HTMLLabelElement>('label')!;
    expect(label.textContent!.trim()).toBe('Buscar película');
    expect(label.htmlFor).toBe(input().id);
    expect(input().getAttribute('autocomplete')).toBe('off');
  });

  it('updates the bound value on every keystroke', () => {
    const { host, type } = setup();
    type('con');
    expect(host.query()).toBe('con');
    type('conj');
    expect(host.query()).toBe('conj');
  });

  it('reflects an externally set value', () => {
    const { fixture, host, input } = setup();
    host.query.set('dune');
    fixture.detectChanges();
    expect(input().value).toBe('dune');
  });

  it('shows the clear button only when there is text, and clearing resets and refocuses the input', () => {
    const { fixture, host, input, type, clear } = setup();
    expect(clear()).toBeNull();
    type('dune');
    expect(clear()!.getAttribute('aria-label')).toBe('Limpiar búsqueda');
    clear()!.click();
    fixture.detectChanges();
    expect(host.query()).toBe('');
    expect(input().value).toBe('');
    expect(clear()).toBeNull();
    expect(document.activeElement).toBe(input());
  });

  it('clears with Escape', () => {
    const { fixture, host, input, type } = setup();
    type('dune');
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.query()).toBe('');
  });

  it('announces the result count politely, with singular, plural and none', () => {
    const { fixture, host, type, status } = setup();
    expect(status()).toBe('');
    type('dune');
    host.count.set(3);
    fixture.detectChanges();
    expect(status()).toBe('3 resultados');
    host.count.set(1);
    fixture.detectChanges();
    expect(status()).toBe('1 resultado');
    host.count.set(0);
    fixture.detectChanges();
    expect(status()).toBe('Sin resultados');
  });

  it('announces nothing when the query is empty, whatever the count', () => {
    const { fixture, host, status } = setup();
    host.count.set(9);
    fixture.detectChanges();
    expect(status()).toBe('');
  });
});
