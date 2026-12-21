import { Component, ElementRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '../../services/auth.service';

/**
 * Account menu for the top bars (client and admin): avatar + name that open a small animated panel with
 * «Salir». On phones (<= 560px) only the avatar shows, and the panel repeats the name.
 */
@Component({
  selector: 'app-account-menu',
  standalone: true,
  templateUrl: './account-menu.html',
  styleUrls: ['./account-menu.css'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()'
  }
})
export class AccountMenuComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Emitted when the menu opens, so a sibling menu can close itself. */
  readonly opened = output<void>();

  readonly isOpen = signal(false);
  readonly initial = computed(() => (this.auth.user()?.name ?? '?').charAt(0).toUpperCase());

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.close());
  }

  toggle() {
    const next = !this.isOpen();
    this.isOpen.set(next);
    if (next) this.opened.emit();
  }

  close() {
    this.isOpen.set(false);
  }

  logout() {
    this.close();
    this.auth.logout();
  }

  onEscape() {
    if (!this.isOpen()) return;
    this.close();
    this.host.nativeElement.querySelector<HTMLElement>('.account-toggle')?.focus();
  }

  onDocumentClick(event: Event) {
    if (this.isOpen() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}
