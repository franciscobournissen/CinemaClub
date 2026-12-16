import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { Role } from '../../models/auth.model';
import { User, UserUpdateRequest } from '../../models/user.model';
import { extractErrorMessage } from '../../models/api-error.model';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [],
  templateUrl: './usuarios.html',
  styleUrls: ['./usuarios.css']
})
export class UsuariosComponent implements OnInit {

  private userService = inject(UserService);
  private auth = inject(AuthService, { optional: true });
  private injector = inject(Injector);

  readonly maxName = 100;
  readonly maxEmail = 100;
  readonly minPassword = 6;
  readonly maxPassword = 72;

  users = signal<User[]>([]);
  loading = signal(true);
  loadError = signal(false);

  formOpen = signal(false);
  editing = signal<User | null>(null);
  name = signal('');
  email = signal('');
  password = signal('');
  role = signal<Role>('CLIENT');
  showPassword = signal(false);

  saving = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  formError = signal<string | null>(null);

  confirmOpen = signal(false);
  private trigger: HTMLElement | null = null;

  isOwnAccount = computed(() => {
    const e = this.editing();
    const me = this.auth?.user();
    return !!e && !!me && me.userId === e.id;
  });

  private static byteLength(s: string): number {
    return new TextEncoder().encode(s).length;
  }

  passwordValid = computed(() => {
    const p = this.password();
    if (this.editing() && p === '') return true;
    return p.trim() !== '' && p.length >= this.minPassword && UsuariosComponent.byteLength(p) <= this.maxPassword;
  });

  valid = computed(() => {
    const n = this.name().trim();
    const e = this.email().trim();
    return n.length > 0 && n.length <= this.maxName
      && e.length <= this.maxEmail && EMAIL_RE.test(e)
      && this.passwordValid();
  });

  /** Before→after lines for the confirmation dialog. */
  changes = computed(() => {
    const u = this.editing();
    if (!u) return [] as string[];
    const lines: string[] = [];
    if (this.name().trim() !== u.name) lines.push(`Nombre: ${u.name} → ${this.name().trim()}`);
    if (this.email().trim() !== u.email) lines.push(`Email: ${u.email} → ${this.email().trim()}`);
    if (this.role() !== u.role) lines.push(`Rol: ${this.roleLabel(u.role)} → ${this.roleLabel(this.role())}`);
    if (this.password() !== '' && this.passwordValid()) lines.push('Se cambiará la contraseña.');
    return lines;
  });

  grantsAdmin = computed(() => {
    const u = this.editing();
    return !!u && u.role !== 'ADMIN' && this.role() === 'ADMIN';
  });

  roleLabel(r: Role): string {
    return r === 'ADMIN' ? 'Administrador' : 'Cliente';
  }

  private focusField(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.loadError.set(false);
    this.userService.getUsers().subscribe({
      next: (data) => {
        this.users.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error trayendo usuarios:', err);
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  openForm() {
    this.resetForm();
    this.message.set(null);
    this.formOpen.set(true);
    this.focusField('user-name');
  }

  startEdit(u: User) {
    this.resetForm();
    this.message.set(null);
    this.editing.set(u);
    this.name.set(u.name);
    this.email.set(u.email);
    this.role.set(u.role);
    this.formOpen.set(true);
    this.focusField('user-name');
  }

  cancelForm() {
    this.resetForm();
    this.message.set(null);
  }

  private resetForm() {
    this.formOpen.set(false);
    this.confirmOpen.set(false);
    this.editing.set(null);
    this.name.set('');
    this.email.set('');
    this.password.set('');
    this.role.set('CLIENT');
    this.showPassword.set(false);
    this.formError.set(null);
  }

  onRoleChange(value: string) {
    this.role.set(value === 'ADMIN' ? 'ADMIN' : 'CLIENT');
  }

  submit() {
    if (!this.valid() || this.saving()) return;
    if (this.editing()) {
      this.formError.set(null);
      if (this.changes().length === 0) {
        this.message.set({ type: 'error', text: 'No hay cambios para guardar.' });
        return;
      }
      this.message.set(null);
      this.trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.confirmOpen.set(true);
      afterNextRender(() => document.getElementById('confirm-cancel')?.focus(), { injector: this.injector });
    } else {
      this.create();
    }
  }

  cancelConfirm() {
    if (this.saving()) return;
    this.confirmOpen.set(false);
    const t = this.trigger;
    this.trigger = null;
    afterNextRender(() => t?.focus(), { injector: this.injector });
  }

  onDialogKeydown(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      this.cancelConfirm();
    } else if (ev.key === 'Tab') {
      const btns = Array.from(document.querySelectorAll<HTMLElement>('#confirm-dialog button:not([disabled])'));
      if (btns.length === 0) return;
      const first = btns[0], last = btns[btns.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  }

  private create() {
    this.saving.set(true);
    this.message.set(null);
    this.formError.set(null);
    this.userService.createUser({
      name: this.name().trim(),
      email: this.email().trim(),
      password: this.password(),
      role: this.role()
    }).subscribe({
      next: (saved) => {
        this.users.update(list => [...list, saved]);
        this.resetForm();
        this.saving.set(false);
        this.message.set({ type: 'success', text: 'Usuario creado.' });
      },
      error: (err) => this.onSaveError(err, 'No pudimos crear el usuario. Intentá de nuevo.')
    });
  }

  confirmEdit() {
    const current = this.editing();
    if (!current || this.saving()) return;
    const body: UserUpdateRequest = {
      name: this.name().trim(),
      email: this.email().trim()
    };
    if (this.role() !== current.role) body.role = this.role();
    if (this.password() !== '' && this.passwordValid()) body.newPassword = this.password();
    this.saving.set(true);
    this.formError.set(null);
    this.userService.updateUser(current.id, body).subscribe({
      next: (saved) => {
        this.users.update(list => list.map(u => (u.id === saved.id ? saved : u)));
        this.trigger = null;
        this.resetForm();
        this.saving.set(false);
        this.message.set({ type: 'success', text: 'Usuario actualizado.' });
      },
      error: (err) => {
        const gone = err?.status === 404;
        this.confirmOpen.set(false);
        this.onSaveError(err, 'No pudimos actualizar el usuario. Intentá de nuevo.');
        if (gone) {
          this.resetForm();
          this.message.set({ type: 'error', text: 'El usuario ya no existe.' });
          this.load();
        }
      }
    });
  }

  private onSaveError(err: unknown, fallback: string) {
    this.saving.set(false);
    this.formError.set(extractErrorMessage(err, fallback));
  }
}
