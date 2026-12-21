import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { RowAction, RowActionsMenuComponent } from './row-actions-menu';

@Component({
  standalone: true,
  imports: [RowActionsMenuComponent],
  template: `<button id="outside" type="button">outside</button>
    <app-row-actions [label]="'Acciones de Dune'" [actions]="actions" (action)="picked.push($event)" />`
})
class HostComponent {
  actions: RowAction[] = [
    { id: 'poster', label: 'Buscar poster' },
    { id: 'edit', label: 'Editar' },
    { id: 'delete', label: 'Eliminar', tone: 'danger' },
    { id: 'off', label: 'No disponible', disabled: true }
  ];
  picked: string[] = [];
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const trigger = () => el.querySelector<HTMLButtonElement>('.row-actions-trigger')!;
  const items = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  const panel = () => el.querySelector<HTMLElement>('[role="menu"]')!;
  return { fixture, host: fixture.componentInstance, el, trigger, items, panel };
}

describe('RowActionsMenuComponent', () => {
  it('renders a labelled trigger that starts collapsed', () => {
    const { trigger, panel } = setup();
    expect(trigger().getAttribute('aria-label')).toBe('Acciones de Dune');
    expect(trigger().getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('opens on click, lists every action as a menu item and marks danger and disabled ones', () => {
    const { fixture, trigger, items, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(panel().classList.contains('open')).toBe(true);
    expect(items().map(i => i.textContent!.trim())).toEqual(['Buscar poster', 'Editar', 'Eliminar', 'No disponible']);
    expect(items()[2].classList.contains('danger')).toBe(true);
    expect(items()[3].disabled).toBe(true);
  });

  it('emits the action id and closes when an item is chosen', () => {
    const { fixture, host, trigger, items, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    items()[1].click();
    fixture.detectChanges();
    expect(host.picked).toEqual(['edit']);
    expect(panel().classList.contains('open')).toBe(false);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('never emits for a disabled item', () => {
    const { fixture, host, trigger, items } = setup();
    trigger().click();
    fixture.detectChanges();
    items()[3].click();
    expect(host.picked).toEqual([]);
  });

  it('closes on Escape and gives the focus back to the trigger', () => {
    const { fixture, trigger, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it('closes when clicking outside', () => {
    const { fixture, el, trigger, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#outside')!.click();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('toggles closed when the trigger is clicked again', () => {
    const { fixture, trigger, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    trigger().click();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('moves between enabled items with the arrow keys, wrapping around, and Home/End', () => {
    const { fixture, trigger, items, panel } = setup();
    trigger().click();
    fixture.detectChanges();
    const key = (k: string) => { panel().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); fixture.detectChanges(); };
    items()[0].focus();
    key('ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    key('ArrowDown');
    expect(document.activeElement).toBe(items()[2]);
    key('ArrowDown'); // skips the disabled item and wraps
    expect(document.activeElement).toBe(items()[0]);
    key('ArrowUp');
    expect(document.activeElement).toBe(items()[2]);
    key('Home');
    expect(document.activeElement).toBe(items()[0]);
    key('End');
    expect(document.activeElement).toBe(items()[2]);
  });
});
