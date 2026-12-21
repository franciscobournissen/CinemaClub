import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { AccountMenuComponent } from './account-menu';
import { AuthService, SESSION_KEY } from '../../services/auth.service';

@Component({ standalone: true, template: '' })
class BlankComponent {}

@Component({
  standalone: true,
  imports: [AccountMenuComponent],
  template: `<button id="outside" type="button">outside</button><app-account-menu (opened)="opened = opened + 1" />`
})
class HostComponent {
  opened = 0;
}

function setup() {
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, JSON.stringify(
    { token: 't', userId: 1, name: 'Francisco', email: 'f@f.com', role: 'ADMIN' }));
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [provideRouter([{ path: 'a', component: BlankComponent }, { path: 'b', component: BlankComponent }]),
      provideHttpClient(), provideHttpClientTesting()]
  });
  const logout = vi.spyOn(TestBed.inject(AuthService), 'logout').mockImplementation(() => undefined);
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const toggle = () => el.querySelector<HTMLButtonElement>('.account-toggle')!;
  const panel = () => el.querySelector<HTMLElement>('.account-panel')!;
  return { fixture, host: fixture.componentInstance, el, toggle, panel, logout };
}

describe('AccountMenuComponent', () => {
  it('shows the avatar and name as a labelled, collapsed toggle', () => {
    const { toggle, panel } = setup();
    expect(toggle().getAttribute('aria-label')).toBe('Cuenta de Francisco');
    expect(toggle().getAttribute('aria-haspopup')).toBe('menu');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-controls')).toBe(panel().id);
    expect(toggle().querySelector('.user-avatar')!.textContent!.trim()).toBe('F');
    expect(toggle().querySelector('.user-name')!.textContent!.trim()).toBe('Francisco');
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('opens with the name and a single action: «Salir»', () => {
    const { fixture, host, toggle, panel } = setup();
    toggle().click();
    fixture.detectChanges();
    expect(host.opened).toBe(1);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(panel().classList.contains('open')).toBe(true);
    expect(panel().querySelector('.account-name')!.textContent).toContain('Francisco');
    expect(Array.from(panel().querySelectorAll('[role="menuitem"]')).map(i => i.textContent!.trim())).toEqual(['Salir']);
  });

  it('logs out from the menu and closes it', () => {
    const { fixture, toggle, panel, logout } = setup();
    toggle().click();
    fixture.detectChanges();
    panel().querySelector<HTMLButtonElement>('button[role="menuitem"]')!.click();
    fixture.detectChanges();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('closes on Escape (focus back on the toggle), on an outside click and after navigating', async () => {
    const { fixture, toggle, panel } = setup();
    toggle().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(toggle());
    toggle().click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
    toggle().click();
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/b');
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('can be closed from outside through close()', () => {
    const { fixture, toggle, panel } = setup();
    toggle().click();
    fixture.detectChanges();
    fixture.debugElement.query(d => d.name === 'app-account-menu').componentInstance.close();
    fixture.detectChanges();
    expect(panel().classList.contains('open')).toBe(false);
  });

  it('renders nothing when there is no session', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.account-toggle')).toBeNull();
  });
});
