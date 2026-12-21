import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { AccountMenuComponent } from '../../shared/account-menu/account-menu';

/** Section labels by URL prefix, most specific first; anything else under /admin is the panel. */
const SECTIONS: { prefix: string; label: string }[] = [
  { prefix: '/admin/peliculas', label: 'Películas' },
  { prefix: '/admin/funciones', label: 'Funciones' },
  { prefix: '/admin/salas', label: 'Salas' },
  { prefix: '/admin/usuarios', label: 'Usuarios' }
];

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, AccountMenuComponent],
  templateUrl: './admin-layout.html',
  styleUrls: ['./admin-layout.css'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()'
  }
})
export class AdminLayoutComponent {
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Phone section menu: the sidebar collapses into a toggle + animated panel. */
  menuOpen = signal(false);
  private account = viewChild(AccountMenuComponent);

  private url = toSignal(
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), map(e => e.urlAfterRedirects)),
    { initialValue: this.router.url }
  );

  currentLabel = computed(() => {
    const url = this.url();
    return SECTIONS.find(s => url.startsWith(s.prefix))?.label ?? 'Panel';
  });

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOpen.set(false));
  }

  toggleMenu() {
    this.account()?.close();
    this.menuOpen.update(open => !open);
  }

  onEscape() {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.host.nativeElement.querySelector<HTMLElement>('.menu-toggle')?.focus();
  }

  onDocumentClick(event: Event) {
    if (this.menuOpen() && !this.host.nativeElement.querySelector('.sidebar')?.contains(event.target as Node)) {
      this.menuOpen.set(false);
    }
  }
}
