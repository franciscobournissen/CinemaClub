import { TestBed, ComponentFixture } from '@angular/core/testing';

import { SeatMapComponent } from './seat-map';
import { CinemaRoom } from '../../../models/cinema-room.model';

const mkRoom = (rows: number, cols: number, disabledSeats = [{ rowNumber: 1, colNumber: 2 }]): CinemaRoom =>
  ({ id: 1, name: 'A', totalRows: rows, totalCols: cols, disabledSeats });

function setup(room = mkRoom(3, 3), occupied = ['2,3'], selected = ['1,1']) {
  const fixture = TestBed.createComponent(SeatMapComponent);
  fixture.componentRef.setInput('room', room);
  fixture.componentRef.setInput('occupied', new Set(occupied));
  fixture.componentRef.setInput('selected', new Set(selected));
  fixture.detectChanges();
  return fixture;
}
const root = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const seatBtns = (f: ComponentFixture<unknown>) => Array.from(root(f).querySelectorAll<HTMLButtonElement>('button.seat'));
const zoomBtn = (f: ComponentFixture<unknown>) => root(f).querySelector<HTMLButtonElement>('.zoom-btn');

/** Stubs ResizeObserver; every observe() reports `width` as the element's clientWidth. */
function stubResize(width: number) {
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: () => void) {}
    observe(el: HTMLElement) {
      Object.defineProperty(el, 'clientWidth', { configurable: true, value: width });
      this.cb();
    }
    disconnect = disconnect;
  });
  return disconnect;
}

afterEach(() => vi.unstubAllGlobals());

describe('SeatMapComponent DOM', () => {
  it('shows only the column number inside each seat', () => {
    expect(seatBtns(setup()).map(b => b.textContent!.trim())).toEqual(['1', '2', '3', '1', '2', '3', '1', '2', '3']);
  });

  it('renders row labels, the screen bar and the scroll container', () => {
    const el = root(setup());
    expect(Array.from(el.querySelectorAll('.row-label')).map(r => r.textContent!.trim())).toEqual(['1', '2', '3']);
    expect(el.querySelector('.row-label')!.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.screen')!.textContent).toContain('PANTALLA');
    expect(el.querySelector('.seat-scroll .seat-map .seat-grid')).not.toBeNull();
  });

  it('exposes state through aria-label and aria-pressed', () => {
    const b = seatBtns(setup());
    expect(b[0].getAttribute('aria-label')).toBe('Fila 1, asiento 1, seleccionado');
    expect(b[0].getAttribute('aria-pressed')).toBe('true');
    expect(b[1].getAttribute('aria-label')).toBe('Fila 1, asiento 2, fuera de servicio');
    expect(b[1].hasAttribute('aria-pressed')).toBe(false);
    expect(b[5].getAttribute('aria-label')).toBe('Fila 2, asiento 3, ocupado');
    expect(b[5].hasAttribute('aria-pressed')).toBe(false);
    expect(b[2].getAttribute('aria-label')).toBe('Fila 1, asiento 3');
    expect(b[2].getAttribute('aria-pressed')).toBe('false');
  });

  it('marks disabled and occupied seats with classes, title and disabled state', () => {
    const b = seatBtns(setup());
    expect(b[1].disabled).toBe(true);
    expect(b[1].classList).toContain('seat-off');
    expect(b[1].classList).not.toContain('seat-taken');
    expect(b[1].getAttribute('title')).toBe('Fuera de servicio');
    expect(b[5].disabled).toBe(true);
    expect(b[5].classList).toContain('seat-taken');
    expect(b[5].classList).not.toContain('seat-off');
    expect(b[5].hasAttribute('title')).toBe(false);
    expect(b[0].classList).toContain('seat-selected');
    expect(b[0].disabled).toBe(false);
  });

  it('renders the legend with the four entries', () => {
    const legend = root(setup()).querySelector('.seat-legend')!;
    for (const t of ['Libre', 'Seleccionada', 'Ocupada', 'Fuera de servicio']) expect(legend.textContent).toContain(t);
    expect(legend.querySelectorAll('.seat-swatch')).toHaveLength(4);
  });

  it('sets the --cols variable on the map so both its max-width and the grid can use it', () => {
    const map = root(setup(mkRoom(2, 5, []))).querySelector<HTMLElement>('.seat-map')!;
    expect(map.style.getPropertyValue('--cols')).toBe('5');
  });
});

describe('SeatMapComponent seatToggle', () => {
  it('emits row and col when a free seat is clicked', () => {
    const f = setup();
    const emitted: { row: number; col: number }[] = [];
    f.componentInstance.seatToggle.subscribe(v => emitted.push(v));
    seatBtns(f)[2].click();
    seatBtns(f)[0].click();
    expect(emitted).toEqual([{ row: 1, col: 3 }, { row: 1, col: 1 }]);
  });

  it('never emits for occupied or disabled seats', () => {
    const f = setup();
    const spy = vi.fn();
    f.componentInstance.seatToggle.subscribe(spy);
    seatBtns(f)[1].click();
    seatBtns(f)[5].click();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('SeatMapComponent zoom', () => {
  it('hides the zoom button when ResizeObserver is unavailable', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    expect(zoomBtn(setup(mkRoom(3, 15, [])))).toBeNull();
  });

  it('hides the zoom button when the fit is comfortable', () => {
    stubResize(326);
    expect(zoomBtn(setup(mkRoom(3, 3, [])))).toBeNull();
  });

  it('toggles zoom for a wide room on a phone-sized viewport', () => {
    stubResize(326);
    const f = setup(mkRoom(3, 15, []));
    const scroll = root(f).querySelector('.seat-scroll')!;
    const btn = zoomBtn(f)!;
    expect(btn).not.toBeNull();
    expect(btn.type).toBe('button');
    expect(btn.textContent!.trim()).toBe('Acercar mapa');
    expect(btn.hasAttribute('aria-pressed')).toBe(false);
    expect(scroll.classList).not.toContain('zoomed');

    btn.click();
    f.detectChanges();
    expect(scroll.classList).toContain('zoomed');
    expect(zoomBtn(f)!.textContent!.trim()).toBe('Ver sala completa');

    zoomBtn(f)!.click();
    f.detectChanges();
    expect(scroll.classList).not.toContain('zoomed');
    expect(zoomBtn(f)!.textContent!.trim()).toBe('Acercar mapa');
  });

  it('re-evaluates when the room changes and disconnects on destroy', () => {
    const disconnect = stubResize(326);
    const f = setup(mkRoom(3, 3, []));
    expect(zoomBtn(f)).toBeNull();
    f.componentRef.setInput('room', mkRoom(3, 15, []));
    f.detectChanges();
    expect(zoomBtn(f)).not.toBeNull();
    f.destroy();
    expect(disconnect).toHaveBeenCalled();
  });
});
