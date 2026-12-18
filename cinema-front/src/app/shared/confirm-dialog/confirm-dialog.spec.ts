import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ConfirmDialogComponent } from './confirm-dialog';

@Component({
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
    <button id="trigger" type="button" (click)="open.set(true)">Abrir</button>
    <app-confirm-dialog idPrefix="t" title="¿Seguro?" [tone]="tone()" [open]="open()" [busy]="busy()" (cancelled)="onCancel()">
      <p>Cuerpo</p>
      <div class="form-actions dialog-actions">
        <button id="first" type="button">Primero</button>
        <button id="last" type="button" (click)="confirms = confirms + 1">Último</button>
      </div>
    </app-confirm-dialog>`
})
class HostComponent {
  open = signal(false);
  busy = signal(false);
  tone = signal<'warning' | 'danger' | 'neutral'>('danger');
  cancels = 0;
  confirms = 0;
  onCancel() { this.cancels++; this.open.set(false); }
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const host = fixture.componentInstance;
  const open = async () => {
    (el.querySelector('#trigger') as HTMLButtonElement).focus();
    host.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const key = (k: string, shift = false) => {
    const ev = new KeyboardEvent('keydown', { key: k, shiftKey: shift, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(ev);
    fixture.detectChanges();
    return ev;
  };
  return { fixture, el, host, open, key };
}

describe('ConfirmDialogComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.body.classList.remove('modal-open');
  });

  it('renders nothing while closed and the dialog with a11y attributes when open', async () => {
    const { el, open } = setup();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    await open();
    const d = el.querySelector('[role=alertdialog]')!;
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(d.getAttribute('aria-labelledby')).toBe('t-title');
    expect(d.getAttribute('aria-describedby')).toBe('t-desc');
    expect(el.querySelector('#t-title')!.textContent).toContain('¿Seguro?');
    expect(el.querySelector('#t-title')!.classList).toContain('tone-danger');
    expect(el.querySelector('#t-desc')!.textContent).toContain('Cuerpo');
    expect(d.querySelector('.form-actions.dialog-actions #first')).not.toBeNull();
  });

  it('moves focus to the first button on open and returns it to the trigger on close', async () => {
    const { el, host, fixture, open } = setup();
    await open();
    expect(document.activeElement?.id).toBe('first');
    host.open.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el.querySelector('[role=alertdialog]')).toBeNull();
    expect(document.activeElement?.id).toBe('trigger');
  });

  it('traps Tab and Shift+Tab inside the dialog', async () => {
    const { open, key } = setup();
    await open();
    (document.getElementById('last') as HTMLElement).focus();
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('first');
    expect(key('Tab', true).defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('last');
  });

  it('Escape emits cancelled', async () => {
    const { host, open, key } = setup();
    await open();
    key('Escape');
    expect(host.cancels).toBe(1);
    expect(host.open()).toBe(false);
  });

  it('busy prevents Escape from cancelling', async () => {
    const { host, el, open, key } = setup();
    host.busy.set(true);
    await open();
    key('Escape');
    expect(host.cancels).toBe(0);
    expect(el.querySelector('[role=alertdialog]')).not.toBeNull();
  });

  it('backdrop click neither cancels nor closes', async () => {
    const { host, el, fixture, open } = setup();
    await open();
    (el.querySelector('.dialog-backdrop') as HTMLElement).click();
    fixture.detectChanges();
    expect(host.cancels).toBe(0);
    expect(host.confirms).toBe(0);
    expect(el.querySelector('[role=alertdialog]')).not.toBeNull();
  });

  it('locks background scroll while open and restores it on close', async () => {
    const { host, fixture, open } = setup();
    document.body.style.overflow = 'scroll';
    await open();
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.classList).toContain('modal-open');
    host.open.set(false);
    fixture.detectChanges();
    expect(document.body.style.overflow).toBe('scroll');
    expect(document.body.classList).not.toContain('modal-open');
  });

  it('restores the scroll lock when destroyed while open', async () => {
    const { fixture, open } = setup();
    await open();
    fixture.destroy();
    expect(document.body.style.overflow).toBe('');
    expect(document.body.classList).not.toContain('modal-open');
  });
});
