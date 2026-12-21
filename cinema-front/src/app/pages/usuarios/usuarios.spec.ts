import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';

import { UsuariosComponent } from './usuarios';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { environment } from '../../../environments/environment';

const ana = { id: 1, name: 'Ana', email: 'ana@x.com', role: 'CLIENT' as const };
const root = { id: 2, name: 'Root', email: 'root@x.com', role: 'ADMIN' as const };

function setup(overrides: Record<string, unknown> = {}) {
  const logout = vi.fn();
  const svc = {
    getUsers: vi.fn(() => of([ana, root])),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    ...overrides
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: UserService, useValue: svc },
      { provide: AuthService, useValue: { user: () => ({ userId: 2 }), logout } }
    ]
  });
  const fixture = TestBed.createComponent(UsuariosComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, cmp: fixture.componentInstance, svc, el, logout };
}

const click = (el: HTMLElement, sel: string) => (el.querySelector(sel) as HTMLButtonElement).click();
const rowsOf = (el: HTMLElement) => Array.from(el.querySelectorAll('.user-row')).map(r => r.textContent ?? '');
const dialog = (el: HTMLElement) => el.querySelector('[role=alertdialog]');

function fillValid(cmp: UsuariosComponent) {
  cmp.name.set('Nuevo'); cmp.email.set('n@x.com'); cmp.password.set('secreto');
}

describe('UserService', () => {
  it('uses the expected URLs, methods and bodies', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const svc = TestBed.inject(UserService);
    const http = TestBed.inject(HttpTestingController);
    const url = environment.apiUrl + '/users';
    svc.getUsers().subscribe();
    expect(http.expectOne(url).request.method).toBe('GET');
    const c = { name: 'A', email: 'a@x.com', password: 'secreto', role: 'CLIENT' as const };
    svc.createUser(c).subscribe();
    const post = http.expectOne(url);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual(c);
    const u = { name: 'A', email: 'a@x.com', role: 'ADMIN' as const, newPassword: 'nuevo12' };
    svc.updateUser(7, u).subscribe();
    const put = http.expectOne(url + '/7');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(u);
    http.verify();
  });
});

describe('UsuariosComponent', () => {
  it('lists users with role badge and edit button', () => {
    const { el } = setup();
    const rows = rowsOf(el);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Cliente');
    expect(rows[1]).toContain('Administrador');
    expect(el.querySelectorAll('.btn-edit')).toHaveLength(2);
  });

  it('marks only the Email column as secondary for phones', () => {
    const { el } = setup();
    const heads = Array.from(el.querySelectorAll('thead th'));
    expect(heads.map(h => h.classList.contains('col-secondary'))).toEqual([false, true, false, false]);
    for (const row of Array.from(el.querySelectorAll('.user-row'))) {
      const cells = Array.from(row.querySelectorAll('td'));
      expect(cells.map(c => c.classList.contains('col-secondary'))).toEqual([false, true, false, false]);
    }
  });

  it('keeps the email visible under the name through a compact line', () => {
    const { el } = setup();
    const rows = Array.from(el.querySelectorAll('.user-row'));
    const emails = rows.map(r => r.querySelector('td:first-child .user-email-compact')?.textContent?.trim());
    expect(emails).toEqual(['ana@x.com', 'root@x.com']);
  });

  it('keeps a single direct Editar button per row that opens the edit form', () => {
    const { cmp, fixture, el } = setup();
    for (const row of Array.from(el.querySelectorAll('.user-row'))) {
      const buttons = row.querySelectorAll('td.actions button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].textContent?.trim()).toBe('Editar');
    }
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    expect(cmp.editing()?.id).toBe(2);
    expect(el.textContent).toContain('Editar usuario «Root»');
  });

  it('shows empty state', () => {
    expect(setup({ getUsers: () => of([]) }).el.textContent).toContain('Todavía no hay usuarios.');
  });

  it('shows a load error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { el } = setup({ getUsers: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    expect(el.textContent).toContain('No pudimos cargar los usuarios.');
  });

  it('create form is hidden by default and opens with focus on the first field', async () => {
    const { fixture, el } = setup();
    expect(el.querySelector('#user-form-panel')).toBeNull();
    document.body.appendChild(el);
    click(el, '.btn-new');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el.querySelector('#user-form-panel')).not.toBeNull();
    expect(el.textContent).toContain('Nuevo usuario');
    expect(document.activeElement?.id).toBe('user-name');
    expect((el.querySelector('#user-role') as HTMLSelectElement).value).toBe('CLIENT');
    el.remove();
  });

  it('validates name, email and password boundaries', () => {
    const { cmp, fixture, el } = setup();
    cmp.openForm(); fixture.detectChanges();
    const btn = el.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    const cases: [string, string, string, boolean][] = [
      ['', 'a@x.com', 'secreto', false],
      ['x'.repeat(101), 'a@x.com', 'secreto', false],
      ['x'.repeat(100), 'a@x.com', 'secreto', true],
      ['A', 'sinarroba', 'secreto', false],
      ['A', 'a@x.com', '12345', false],
      ['A', 'a@x.com', '123456', true],
      ['A', 'a@x.com', 'x'.repeat(72), true],
      ['A', 'a@x.com', 'x'.repeat(73), false]
    ];
    for (const [n, e, p, ok] of cases) {
      cmp.name.set(n); cmp.email.set(e); cmp.password.set(p);
      fixture.detectChanges();
      expect(btn.disabled).toBe(!ok);
    }
    expect(cmp.role()).toBe('CLIENT');
  });

  it('warns when Administrador is chosen', () => {
    const { cmp, fixture, el } = setup();
    cmp.openForm(); fixture.detectChanges();
    expect(el.querySelector('.admin-warning')).toBeNull();
    cmp.onRoleChange('ADMIN'); fixture.detectChanges();
    expect(el.querySelector('.admin-warning')?.textContent).toContain('Un administrador tiene acceso total al panel.');
  });

  it('create success closes the form and shows the message', () => {
    const created = { id: 3, name: 'Nuevo', email: 'n@x.com', role: 'CLIENT' as const };
    const { cmp, svc, fixture, el } = setup({ createUser: vi.fn(() => of(created)) });
    cmp.openForm(); fillValid(cmp); fixture.detectChanges();
    click(el, 'button[type=submit]'); fixture.detectChanges();
    expect(svc.createUser).toHaveBeenCalledWith({ name: 'Nuevo', email: 'n@x.com', password: 'secreto', role: 'CLIENT' });
    expect(el.querySelector('#user-form-panel')).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Usuario creado.');
    expect(rowsOf(el)).toHaveLength(3);
  });

  it('duplicate email keeps the form open with the backend message', () => {
    const err = new HttpErrorResponse({ status: 409, error: { error: 'Ya existe una cuenta con ese email.' } });
    const { cmp, fixture, el } = setup({ createUser: vi.fn(() => throwError(() => err)) });
    cmp.openForm(); fillValid(cmp); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    expect(el.querySelector('#user-form-panel')).not.toBeNull();
    expect(el.querySelector('.form-error')?.textContent).toContain('Ya existe una cuenta con ese email.');
    expect(cmp.saving()).toBe(false);
  });

  it('cancel closes and resets the create form', () => {
    const { cmp, fixture, el } = setup();
    cmp.openForm(); fillValid(cmp); fixture.detectChanges();
    click(el, '.btn-cancel-form'); fixture.detectChanges();
    expect(el.querySelector('#user-form-panel')).toBeNull();
    expect(cmp.name()).toBe('');
  });

  it('edit opens prefilled with optional password', () => {
    const { cmp, fixture, el } = setup();
    click(el, '.btn-edit'); fixture.detectChanges();
    expect(el.textContent).toContain('Editar usuario «Ana»');
    expect(el.textContent).toContain('Nueva contraseña (dejar vacío para no cambiarla)');
    expect((el.querySelector('#user-name') as HTMLInputElement).value).toBe('Ana');
    expect((el.querySelector('#user-email') as HTMLInputElement).value).toBe('ana@x.com');
    expect((el.querySelector('#user-role') as HTMLSelectElement).value).toBe('CLIENT');
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
    expect(cmp.editing()?.id).toBe(1);
  });

  it('disables the role select on the own account', () => {
    const { fixture, el } = setup();
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    expect((el.querySelector('#user-role') as HTMLSelectElement).disabled).toBe(true);
    expect(el.textContent).toContain('No podés cambiar tu propio rol.');
  });

  it('role select is enabled for other accounts', () => {
    const { fixture, el } = setup();
    click(el, '.btn-edit'); fixture.detectChanges();
    expect((el.querySelector('#user-role') as HTMLSelectElement).disabled).toBe(false);
    expect(el.textContent).not.toContain('No podés cambiar tu propio rol.');
  });

  it('saving changes opens the confirmation dialog without calling the backend', () => {
    const { cmp, svc, fixture, el } = setup();
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.name.set('Ana María'); cmp.email.set('am@x.com'); cmp.onRoleChange('ADMIN'); cmp.password.set('clave-secreta');
    fixture.detectChanges();
    click(el, 'button[type=submit]'); fixture.detectChanges();
    const d = dialog(el) as HTMLElement;
    expect(d).not.toBeNull();
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(d.querySelector('#confirm-title')?.textContent).toContain('¡Atención!');
    const text = d.textContent ?? '';
    expect(text).toContain('Estás por editar datos de clientes. ¿Querés continuar?');
    expect(text).toContain('Nombre: Ana → Ana María');
    expect(text).toContain('Email: ana@x.com → am@x.com');
    expect(text).toContain('Rol: Cliente → Administrador');
    expect(text).toContain('Se cambiará la contraseña.');
    expect(text).not.toContain('clave-secreta');
    expect(text).toContain('Le dará acceso total al panel de administración.');
    expect(svc.updateUser).not.toHaveBeenCalled();
  });

  it('says "un administrador" when editing an admin and omits the grant line', () => {
    const { cmp, fixture, el } = setup();
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    cmp.name.set('Root 2'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    expect(dialog(el)?.textContent).toContain('Estás por editar datos de un administrador. ¿Querés continuar?');
    expect(dialog(el)?.textContent).not.toContain('acceso total al panel de administración');
  });

  it('no changes: no dialog, shows message and keeps the form open', () => {
    const { cmp, svc, fixture, el } = setup();
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    expect(dialog(el)).toBeNull();
    expect(el.querySelector('.alert-error')?.textContent).toContain('No hay cambios para guardar.');
    expect(el.querySelector('#user-form-panel')).not.toBeNull();
    expect(svc.updateUser).not.toHaveBeenCalled();
  });

  it('Cancelar and Escape close the dialog without calling the backend', () => {
    const { cmp, svc, fixture, el } = setup();
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.name.set('Otro'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-no'); fixture.detectChanges();
    expect(dialog(el)).toBeNull();
    cmp.submit(); fixture.detectChanges();
    expect(dialog(el)).not.toBeNull();
    dialog(el)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(dialog(el)).toBeNull();
    expect(el.querySelector('#user-form-panel')).not.toBeNull();
    expect(svc.updateUser).not.toHaveBeenCalled();
  });

  it('Sí, editar calls updateUser once, omits blank password, and refreshes the row', () => {
    const updated = { id: 1, name: 'Otro', email: 'ana@x.com', role: 'CLIENT' as const };
    const { cmp, svc, fixture, el } = setup({ updateUser: vi.fn(() => of(updated)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.name.set(' Otro '); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(svc.updateUser).toHaveBeenCalledTimes(1);
    expect(svc.updateUser).toHaveBeenCalledWith(1, { name: 'Otro', email: 'ana@x.com' });
    expect('role' in svc.updateUser.mock.calls[0][1]).toBe(false);
    expect('newPassword' in svc.updateUser.mock.calls[0][1]).toBe(false);
    expect(dialog(el)).toBeNull();
    expect(el.querySelector('#user-form-panel')).toBeNull();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Usuario actualizado.');
    expect(rowsOf(el)[0]).toContain('Otro');
  });

  it('changing the OWN password logs the admin out with the password-changed notice', () => {
    const updated = { ...root };
    const { cmp, svc, fixture, el, logout } = setup({ updateUser: vi.fn(() => of(updated)) });
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    cmp.password.set('nueva123'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(svc.updateUser).toHaveBeenCalledWith(2, { name: 'Root', email: 'root@x.com', newPassword: 'nueva123' });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(logout).toHaveBeenCalledWith('password-changed');
    expect(cmp.saving()).toBe(false);
  });

  it('editing the own account WITHOUT a new password does not log out', () => {
    const { cmp, fixture, el, logout } = setup({ updateUser: vi.fn(() => of(root)) });
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    cmp.name.set('Root 2'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(logout).not.toHaveBeenCalled();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Usuario actualizado.');
  });

  it("changing ANOTHER user's password does not log the admin out", () => {
    const { cmp, fixture, el, logout } = setup({ updateUser: vi.fn(() => of(ana)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.password.set('nueva123'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(logout).not.toHaveBeenCalled();
    expect(el.querySelector('.alert-success')?.textContent).toContain('Usuario actualizado.');
  });

  it('a failed own-password change does not log out', () => {
    const { cmp, fixture, el, logout } = setup({
      updateUser: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 400, error: { error: 'x' } })))
    });
    (el.querySelectorAll('.btn-edit')[1] as HTMLButtonElement).click(); fixture.detectChanges();
    cmp.password.set('nueva123'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(logout).not.toHaveBeenCalled();
  });

  it('sends newPassword when typed', () => {
    const { cmp, svc, fixture, el } = setup({ updateUser: vi.fn(() => of(ana)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.password.set('nueva123'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    expect(svc.updateUser).toHaveBeenCalledWith(1, { name: 'Ana', email: 'ana@x.com', newPassword: 'nueva123' });
  });

  it('sends role only when it differs from the role the form was opened with', () => {
    const { cmp, svc, fixture, el } = setup({ updateUser: vi.fn(() => of(ana)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.onRoleChange('ADMIN'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes');
    expect(svc.updateUser).toHaveBeenCalledWith(1, { name: 'Ana', email: 'ana@x.com', role: 'ADMIN' });
  });

  it('whitespace-only password is invalid in create and edit and never offers a password change', () => {
    const { cmp, fixture, el } = setup();
    click(el, '.btn-new'); fixture.detectChanges();
    fillValid(cmp); cmp.password.set('        '); fixture.detectChanges();
    expect(cmp.valid()).toBe(false);
    cmp.cancelForm();
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.password.set('        '); fixture.detectChanges();
    expect(cmp.valid()).toBe(false);
    expect(cmp.changes()).not.toContain('Se cambiará la contraseña.');
    cmp.password.set(''); expect(cmp.valid()).toBe(true);
    cmp.password.set('nueva123'); expect(cmp.changes()).toContain('Se cambiará la contraseña.');
  });


  it('update error closes the dialog, keeps the form and shows the message', () => {
    const err = new HttpErrorResponse({ status: 409, error: { error: 'Ya existe una cuenta con ese email.' } });
    const { cmp, fixture, el } = setup({ updateUser: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.email.set('otro@x.com'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(dialog(el)).toBeNull();
    expect(el.querySelector('#user-form-panel')).not.toBeNull();
    expect(el.querySelector('.form-error')?.textContent).toContain('Ya existe una cuenta con ese email.');
  });

  it('404 on update shows "El usuario ya no existe." and reloads the list', () => {
    const err = new HttpErrorResponse({ status: 404 });
    const { cmp, svc, fixture, el } = setup({ updateUser: vi.fn(() => throwError(() => err)) });
    click(el, '.btn-edit'); fixture.detectChanges();
    cmp.name.set('Zed'); fixture.detectChanges();
    cmp.submit(); fixture.detectChanges();
    click(el, '.btn-confirm-yes'); fixture.detectChanges();
    expect(el.textContent).toContain('El usuario ya no existe.');
    expect(svc.getUsers).toHaveBeenCalledTimes(2);
    expect(dialog(el)).toBeNull();
  });
});
