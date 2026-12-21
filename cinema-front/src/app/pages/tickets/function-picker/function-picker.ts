import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { CinemaFunction } from '../../../models/cinema-function.model';
import { NOW } from '../../../utils/function-time';
import { formatFunctionTime, groupFunctionsByDay } from '../../../utils/function-days';
import { RoomLabelPipe } from '../../../pipes/room-label.pipe';
import { PricePipe } from '../../../pipes/price.pipe';

export type FunctionPickerStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-function-picker',
  standalone: true,
  imports: [RoomLabelPipe, PricePipe],
  templateUrl: './function-picker.html',
  styleUrls: ['./function-picker.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FunctionPickerComponent {
  readonly functions = input.required<CinemaFunction[]>();
  readonly selectedId = input<number | null>(null);
  readonly status = input<FunctionPickerStatus>('ready');

  readonly functionSelect = output<number>();
  readonly retry = output<void>();

  readonly timeText = formatFunctionTime;

  private readonly now = inject(NOW);

  /** Sorted copy (the input is never mutated), grouped by local day. */
  readonly groups = computed(() => {
    const sorted = [...this.functions()].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    return groupFunctionsByDay(sorted, this.now());
  });

  /**
   * Day key currently shown. Follows the day of `selectedId` whenever it changes to a
   * non-null value; otherwise keeps the user's pick; falls back to the first day.
   */
  readonly activeDayKey = linkedSignal<{ sel: number | null; keys: string[]; selDay: string | null }, string | null>({
    source: () => {
      const sel = this.selectedId();
      const groups = this.groups();
      const selDay = sel === null ? null : groups.find(g => g.functions.some(f => f.id === sel))?.key ?? null;
      return { sel, keys: groups.map(g => g.key), selDay };
    },
    computation: (src, prev) => {
      const first = src.keys[0] ?? null;
      const selChanged = !prev || prev.source.sel !== src.sel;
      if (selChanged && src.selDay) return src.selDay;
      if (prev && prev.value !== null && src.keys.includes(prev.value)) return prev.value;
      return src.selDay ?? first;
    }
  });

  readonly activeGroup = computed(() => {
    const groups = this.groups();
    return groups.find(g => g.key === this.activeDayKey()) ?? groups[0] ?? null;
  });

  pickDay(key: string) {
    this.activeDayKey.set(key);
  }
}
