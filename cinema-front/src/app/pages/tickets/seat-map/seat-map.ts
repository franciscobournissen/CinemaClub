import {
  Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild
} from '@angular/core';

import { CinemaRoom } from '../../../models/cinema-room.model';
import { isSeatDisabled } from '../../../utils/room-capacity';

const LABEL_PX = 20;
const GAP_PX = 3;
const COMFORT_SEAT_PX = 32;
export const ZOOM_SEAT_PX = 40;

@Component({
  selector: 'app-seat-map',
  standalone: true,
  templateUrl: './seat-map.html',
  styleUrls: ['./seat-map.css']
})
export class SeatMapComponent {
  readonly room = input.required<CinemaRoom>();
  readonly occupied = input.required<ReadonlySet<string>>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly seatToggle = output<{ row: number; col: number }>();

  readonly zoomed = signal(false);
  private readonly viewportWidth = signal(0);

  private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');

  readonly rows = computed(() => Array.from({ length: this.room().totalRows }, (_, i) => i + 1));
  readonly cols = computed(() => this.room().totalCols);
  readonly colList = computed(() => Array.from({ length: this.cols() }, (_, i) => i + 1));

  /** True when fitting the map would shrink seats below a comfortable size. */
  readonly canZoom = computed(() => {
    const width = this.viewportWidth();
    const cols = this.cols();
    if (width <= 0 || cols <= 0) return false;
    return (width - LABEL_PX - GAP_PX * cols) / cols < COMFORT_SEAT_PX;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.scroll()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.viewportWidth.set(el.clientWidth));
      observer.observe(el);
      this.viewportWidth.set(el.clientWidth);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  toggleZoom() {
    this.zoomed.update(z => !z);
  }

  isOccupied(row: number, col: number): boolean {
    return this.occupied().has(`${row},${col}`);
  }

  isSelected(row: number, col: number): boolean {
    return this.selected().has(`${row},${col}`);
  }

  isDisabledSeat(row: number, col: number): boolean {
    return isSeatDisabled(this.room(), row, col);
  }

  seatLabel(row: number, col: number): string {
    const base = `Fila ${row}, asiento ${col}`;
    if (this.isDisabledSeat(row, col)) return `${base}, fuera de servicio`;
    if (this.isOccupied(row, col)) return `${base}, ocupado`;
    return this.isSelected(row, col) ? `${base}, seleccionado` : base;
  }
}
