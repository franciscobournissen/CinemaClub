import { Component, DestroyRef, Injector, afterNextRender, effect, inject, input, output } from '@angular/core';

export type DialogTone = 'warning' | 'danger' | 'neutral';

let nextId = 0;

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal dialog. Project the body as default content and the buttons
 * in an element with class "dialog-actions" (usually `<div class="form-actions dialog-actions">`).
 * It never closes by itself: the parent reacts to `cancelled` (Escape) and flips `open`.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  templateUrl: './confirm-dialog.html',
  styleUrls: ['./confirm-dialog.css'],
  host: { '(document:keydown)': 'onKeydown($event)' }
})
export class ConfirmDialogComponent {
  open = input(false);
  title = input('');
  tone = input<DialogTone>('neutral');
  /** While busy, Escape does not cancel. */
  busy = input(false);
  /** Prefix for the generated ids (`<prefix>-dialog`, `-title`, `-desc`). */
  idPrefix = input('cd-' + ++nextId);
  role = input<'alertdialog' | 'dialog'>('alertdialog');

  cancelled = output<void>();

  private injector = inject(Injector);
  private previousFocus: HTMLElement | null = null;
  private previousOverflow: string | null = null;
  private wasOpen = false;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (isOpen && !this.wasOpen) {
        this.wasOpen = true;
        this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        this.lockScroll();
        afterNextRender(() => this.focusInitial(), { injector: this.injector });
      } else if (!isOpen && this.wasOpen) {
        this.wasOpen = false;
        this.unlockScroll();
        const t = this.previousFocus;
        this.previousFocus = null;
        afterNextRender(() => {
          if (t && t.isConnected && t !== document.body) t.focus();
        }, { injector: this.injector });
      }
    });
    inject(DestroyRef).onDestroy(() => this.unlockScroll());
  }

  private dialogEl(): HTMLElement | null {
    return document.getElementById(this.idPrefix() + '-dialog');
  }

  private focusables(): HTMLElement[] {
    const d = this.dialogEl();
    return d ? Array.from(d.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];
  }

  private focusInitial() {
    const d = this.dialogEl();
    if (!d) return;
    const target = d.querySelector<HTMLElement>('[data-autofocus]') ?? d.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
  }

  private lockScroll() {
    if (this.previousOverflow !== null) return;
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('modal-open');
  }

  private unlockScroll() {
    if (this.previousOverflow === null) return;
    document.body.style.overflow = this.previousOverflow;
    document.body.classList.remove('modal-open');
    this.previousOverflow = null;
  }

  onKeydown(ev: KeyboardEvent) {
    if (!this.open()) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      if (!this.busy()) this.cancelled.emit();
    } else if (ev.key === 'Tab') {
      const items = this.focusables();
      if (items.length === 0) { ev.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      const d = this.dialogEl();
      const active = document.activeElement;
      if (!d || !active || !d.contains(active)) { ev.preventDefault(); first.focus(); }
      else if (ev.shiftKey && active === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && active === last) { ev.preventDefault(); first.focus(); }
    }
  }
}
