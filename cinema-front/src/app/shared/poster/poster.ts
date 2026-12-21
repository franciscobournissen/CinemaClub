import { Component, computed, input, signal } from '@angular/core';

/** 'fill' stretches to the width of its container (poster grids). */
export type PosterSize = 'sm' | 'md' | 'lg' | 'xl' | 'fill';

let nextId = 0;

/**
 * Movie poster with a 2:3 ratio. Shows the image when there is a url and it loads;
 * otherwise (no url or load error) shows a self-contained SVG placeholder.
 */
@Component({
  selector: 'app-poster',
  standalone: true,
  templateUrl: './poster.html',
  styleUrls: ['./poster.css'],
  host: { '[class.fill]': "size() === 'fill'" }
})
export class PosterComponent {
  url = input<string | null | undefined>(null);
  title = input('');
  size = input<PosterSize>('md');

  /** Unique gradient id so several placeholders on one page never clash. */
  readonly gradientId = `poster-bg-${++nextId}`;

  /** Url that failed to load; a different url gets a fresh attempt. */
  private failedUrl = signal<string | null>(null);

  showImage = computed(() => {
    const u = this.url();
    return !!u && this.failedUrl() !== u;
  });

  onError() {
    this.failedUrl.set(this.url() ?? null);
  }
}
