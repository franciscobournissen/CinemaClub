import {
  Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, input, output, signal
} from '@angular/core';

export interface RowAction {
  id: string;
  label: string;
  /** Destructive actions (delete) get the danger colour. */
  tone?: 'danger';
  disabled?: boolean;
}

/** Rough height of one menu item plus padding, used only to decide whether to open upwards. */
const ITEM_PX = 44;
const GAP_PX = 4;

/**
 * "More actions" menu for a table row on phones. The panel is `position: fixed` (placed from the
 * trigger's rectangle) so a scrolling table wrapper never clips it, and it closes on scroll/resize.
 */
@Component({
  selector: 'app-row-actions',
  standalone: true,
  templateUrl: './row-actions-menu.html',
  styleUrls: ['./row-actions-menu.css'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
    '(window:resize)': 'close()'
  }
})
export class RowActionsMenuComponent {
  /** Accessible name of the trigger, e.g. "Acciones de Dune". */
  readonly label = input.required<string>();
  readonly actions = input.required<RowAction[]>();
  readonly action = output<string>();

  readonly isOpen = signal(false);
  readonly top = signal<number | null>(null);
  readonly bottom = signal<number | null>(null);
  readonly right = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly onScroll = () => this.close();

  constructor() {
    inject(DestroyRef).onDestroy(() => document.removeEventListener('scroll', this.onScroll, true));
  }

  toggle() {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  open() {
    const trigger = this.host.nativeElement.querySelector<HTMLElement>('.row-actions-trigger');
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      const needed = this.actions().length * ITEM_PX + 16;
      const fitsBelow = rect.bottom + GAP_PX + needed <= window.innerHeight;
      this.right.set(Math.max(document.documentElement.clientWidth - rect.right, 0));
      this.top.set(fitsBelow ? rect.bottom + GAP_PX : null);
      this.bottom.set(fitsBelow ? null : window.innerHeight - rect.top + GAP_PX);
    }
    this.isOpen.set(true);
    document.addEventListener('scroll', this.onScroll, true);
    afterNextRender(() => this.enabledItems()[0]?.focus(), { injector: this.injector });
  }

  close(restoreFocus = false) {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    document.removeEventListener('scroll', this.onScroll, true);
    if (restoreFocus) {
      this.host.nativeElement.querySelector<HTMLElement>('.row-actions-trigger')?.focus();
    }
  }

  choose(item: RowAction) {
    if (item.disabled) return;
    this.close(true);
    this.action.emit(item.id);
  }

  onEscape() {
    this.close(true);
  }

  onDocumentClick(event: Event) {
    if (this.isOpen() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  onMenuKeydown(event: KeyboardEvent) {
    const items = this.enabledItems();
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowDown': next = (current + 1) % items.length; break;
      case 'ArrowUp': next = (current - 1 + items.length) % items.length; break;
      case 'Home': next = 0; break;
      case 'End': next = items.length - 1; break;
      case 'Tab': this.close(); return;
      default: return;
    }
    event.preventDefault();
    items[next].focus();
  }

  private enabledItems(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));
  }
}
