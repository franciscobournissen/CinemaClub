import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CinemaFunction } from '../../../models/cinema-function.model';
import { NOW } from '../../../utils/function-time';
import { FunctionPickerComponent } from './function-picker';

function fn(id: number, startTime: string, title = 'Film ' + id): CinemaFunction {
  return {
    id, startTime, price: 5000,
    movie: { id: 100 + id, title } as CinemaFunction['movie'],
    room: { id: 1, name: '1' } as CinemaFunction['room']
  };
}

const A = fn(1, '2030-01-01T20:00:00');
const B = fn(2, '2030-01-01T22:00:00');
const C = fn(3, '2030-01-02T18:00:00');
const D = fn(4, '2030-01-05T19:00:00');

describe('FunctionPickerComponent', () => {
  let fixture: ComponentFixture<FunctionPickerComponent>;
  let el: HTMLElement;
  let selected: number[];
  let retries: number;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FunctionPickerComponent],
      providers: [{ provide: NOW, useValue: () => new Date('2030-01-01T09:00:00') }]
    });
    fixture = TestBed.createComponent(FunctionPickerComponent);
    el = fixture.nativeElement;
    selected = [];
    retries = 0;
    fixture.componentInstance.functionSelect.subscribe(id => selected.push(id));
    fixture.componentInstance.retry.subscribe(() => retries++);
  });

  function set(inputs: Record<string, unknown>) {
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }
  const chips = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button.day-chip'));
  const options = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button.func-option'));
  const ids = () => options().map(o => o.querySelector('.func-title')!.textContent!.trim());
  const pressed = () => chips().filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.textContent!.trim());

  it('renders day chips in order and sorts unsorted input', () => {
    set({ functions: [D, C, B, A] });
    expect(chips().map(c => c.textContent!.trim())).toEqual(['Hoy', 'Mañana', 'Sábado 5 de enero']);
    expect(ids()).toEqual(['Film 1', 'Film 2']);
    expect(el.querySelector('.days')!.getAttribute('role')).toBe('group');
    expect(el.querySelector('.days')!.getAttribute('aria-label')).toBe('Día de la función');
  });

  it('shows option details and defaults to the first day', () => {
    set({ functions: [A, C] });
    expect(pressed()).toEqual(['Hoy']);
    const text = options()[0].textContent!;
    expect(text).toContain('20:00');
    expect(text).toContain('Film 1');
    expect(text).toContain('Sala 1');
    expect(options()[0].querySelector('.func-price')!.textContent!.trim()).not.toBe('');
  });

  it('switches the listed functions on day click without emitting', () => {
    set({ functions: [A, B, C] });
    chips()[1].click();
    fixture.detectChanges();
    expect(ids()).toEqual(['Film 3']);
    expect(pressed()).toEqual(['Mañana']);
    expect(selected).toEqual([]);
  });

  it('emits the function id on click', () => {
    set({ functions: [A, B] });
    options()[1].click();
    expect(selected).toEqual([2]);
  });

  it('marks the selected option and activates its day', () => {
    set({ functions: [A, B, C], selectedId: 3 });
    expect(pressed()).toEqual(['Mañana']);
    expect(options().map(o => o.getAttribute('aria-pressed'))).toEqual(['true']);
    chips()[0].click();
    fixture.detectChanges();
    expect(options().map(o => o.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
  });

  it('follows selectedId to another day even after the user picked one', () => {
    set({ functions: [A, B, C, D], selectedId: 1 });
    chips()[2].click();
    fixture.detectChanges();
    expect(pressed()).toEqual(['Sábado 5 de enero']);
    set({ selectedId: 3 });
    expect(pressed()).toEqual(['Mañana']);
    expect(ids()).toEqual(['Film 3']);
  });

  it('falls back to the first day when the picked day disappears', () => {
    set({ functions: [A, C, D] });
    chips()[1].click();
    fixture.detectChanges();
    set({ functions: [A, D] });
    expect(pressed()).toEqual(['Hoy']);
    expect(ids()).toEqual(['Film 1']);
  });

  it('shows only the loading state while loading', () => {
    set({ functions: [], status: 'loading' });
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Buscando funciones…');
    expect(el.querySelector('.days')).toBeNull();
    expect(el.textContent).not.toContain('No hay funciones');
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows only the error state and emits retry', () => {
    set({ functions: [], status: 'error' });
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('No pudimos cargar las funciones.');
    expect(el.textContent).not.toContain('No hay funciones');
    expect(el.querySelector('[role="status"]')).toBeNull();
    const btn = el.querySelector<HTMLButtonElement>('[role="alert"] button.btn.btn-secondary')!;
    expect(btn.textContent!.trim()).toBe('Reintentar');
    btn.click();
    expect(retries).toBe(1);
  });

  it('shows the empty state when ready with no functions', () => {
    set({ functions: [] });
    expect(el.querySelector('.empty-state')!.textContent).toContain('No hay funciones próximas por ahora.');
    expect(el.querySelector('.days')).toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('does not mutate the input array', () => {
    const input = [C, B, A];
    set({ functions: input });
    expect(input).toEqual([C, B, A]);
  });
});
