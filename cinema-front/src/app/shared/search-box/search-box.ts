import { Component, ElementRef, computed, input, model, viewChild } from '@angular/core';

let nextId = 0;

/**
 * Search field for lists: labelled input, a clear button and a polite live region with the result
 * count. It only holds the text (two-way `value`); the filtering is up to the page.
 */
@Component({
  selector: 'app-search-box',
  standalone: true,
  templateUrl: './search-box.html',
  styleUrls: ['./search-box.css']
})
export class SearchBoxComponent {
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly value = model('');
  /** Number of results for the current text; null while unknown. */
  readonly resultCount = input<number | null>(null);

  readonly inputId = `search-box-${++nextId}`;
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  readonly status = computed(() => {
    const count = this.resultCount();
    if (!this.value().trim() || count === null) return '';
    if (count === 0) return 'Sin resultados';
    return count === 1 ? '1 resultado' : `${count} resultados`;
  });

  onInput(event: Event) {
    this.value.set((event.target as HTMLInputElement).value);
  }

  clear() {
    this.value.set('');
    this.field().nativeElement.focus();
  }
}
