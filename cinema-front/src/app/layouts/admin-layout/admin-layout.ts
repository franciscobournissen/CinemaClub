import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { AuthService } from '../../services/auth.service';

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
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin-layout.html',
  styleUrls: ['./admin-layout.css'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()'
  }
})
export class AdminLayoutComponent {
  auth = inject(AuthService);
  initial = computed(() => (this.auth.user()?.name ?? '?').charAt(0).toUpperCase());

  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Phone section menu: the sidebar collapses into a toggle + animated panel. */
  menuOpen = signal(false);
  /** Phone account menu: avatar toggle with the name, «Ver cartelera» and «Salir». */
  accountOpen = signal(false);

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
      .subscribe(() => {
        this.menuOpen.set(false);
        this.accountOpen.set(false);
      });
  }

  toggleMenu() {
    this.accountOpen.set(false);
    this.menuOpen.update(open => !open);
  }

  toggleAccount() {
    this.menuOpen.set(false);
    this.accountOpen.update(open => !open);
  }

  logout() {
    this.accountOpen.set(false);
    this.auth.logout();
  }

  onEscape() {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.menu-toggle')?.focus();
    } else if (this.accountOpen()) {
      this.accountOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.account-toggle')?.focus();
    }
  }

  onDocumentClick(event: Event) {
    const target = event.target as Node;
    const root = this.host.nativeElement;
    if (this.menuOpen() && !root.querySelector('.sidebar')?.contains(target)) {
      this.menuOpen.set(false);
    }
    if (this.accountOpen() && !root.querySelector('.account')?.contains(target)) {
      this.accountOpen.set(false);
    }
  }
}
