import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { Subscription, forkJoin } from 'rxjs';

import { RowAction, RowActionsMenuComponent } from '../../shared/row-actions/row-actions-menu';
import { CompactViewport } from '../../shared/viewport/compact-viewport';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';
import { CinemaFunction, FunctionImpact } from '../../models/cinema-function.model';
import { CinemaRoom } from '../../models/cinema-room.model';
import { Movie } from '../../models/movie.model';
import { FunctionCheckResponse } from '../../models/function-check.model';
import { extractErrorMessage } from '../../models/api-error.model';
import { formatPrice } from '../../utils/price';
import { NOW, isUpcoming } from '../../utils/function-time';
import { roomCapacity } from '../../utils/room-capacity';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** Local "yyyy-MM-ddTHH:mm" as used by datetime-local inputs. */
function toLocalInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'app-admin-funciones',
  standalone: true,
  imports: [RoomLabelPipe, ConfirmDialogComponent, RowActionsMenuComponent],
  templateUrl: './admin-funciones.html',
  styleUrls: ['./admin-funciones.css']
})
export class AdminFuncionesComponent implements OnInit {

  private functionService = inject(FunctionService);
  private movieService = inject(MovieService);
  private roomService = inject(RoomService);

  private injector = inject(Injector);
  private now = inject(NOW);
  readonly compact = inject(CompactViewport).compact;

  private focusField(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  functions = signal<CinemaFunction[]>([]);
  formOpen = signal(false);
  movies = signal<Movie[]>([]);
  rooms = signal<CinemaRoom[]>([]);
  loading = signal(true);
  loadError = signal(false);
  optionsError = signal(false);

  step = signal<'form' | 'review'>('form');
  movieId = signal<number | null>(null);
  roomId = signal<number | null>(null);
  startTime = signal('');
  price = signal<number | null>(null);
  minStart = toLocalInput(new Date());

  checking = signal(false);
  check = signal<FunctionCheckResponse | null>(null);
  confirmed = signal(false);
  publishing = signal(false);
  reviewError = signal<string | null>(null);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  /** Función en edición; null = flujo de creación. */
  editing = signal<CinemaFunction | null>(null);

  /** Función pendiente de confirmación de borrado (abre el modal). */
  deleteTarget = signal<CinemaFunction | null>(null);
  /** Impacto del borrado (entradas vendidas); null mientras carga o si falló. */
  deleteImpact = signal<FunctionImpact | null>(null);
  impactLoading = signal(false);
  impactFailed = signal(false);
  private impactSub: Subscription | null = null;
  deletingId = signal<number | null>(null);

  sorted = computed(() =>
    [...this.functions()].sort((a, b) => a.startTime.localeCompare(b.startTime)));

  selectedMovie = computed(() => this.movies().find(m => m.id === this.movieId()) ?? null);
  capacityOf = roomCapacity;

  selectedRoom = computed(() => this.rooms().find(r => r.id === this.roomId()) ?? null);

  valid = computed(() => {
    const p = this.price();
    return this.movieId() !== null && this.roomId() !== null
      && this.startTime() !== ''
      && p !== null && Number.isFinite(p) && p > 0;
  });

  ticketsSold = computed(() => this.check()?.ticketsSold ?? 0);

  /** Before/after de cada campo (solo útil al editar). */
  diff = computed(() => {
    const f = this.editing();
    if (!f) return [];
    return [
      { key: 'movie', label: 'Película', before: f.movie.title, after: this.selectedMovie()?.title ?? '', changed: f.movie.id !== this.movieId() },
      { key: 'room', label: 'Sala', before: f.room.name, after: this.selectedRoom()?.name ?? '', changed: f.room.id !== this.roomId() },
      { key: 'start', label: 'Inicio', before: this.formatDate(f.startTime), after: this.formatDate(this.startTime()),
        changed: toLocalInput(new Date(f.startTime)) !== this.startTime().slice(0, 16) },
      { key: 'price', label: 'Precio', before: this.formatPrice(f.price), after: this.formatPrice(this.price() ?? 0), changed: f.price !== this.price() }
    ];
  });

  hasChanges = computed(() => this.diff().some(d => d.changed));
  priceChanged = computed(() => this.diff().some(d => d.key === 'price' && d.changed));

  canPublish = computed(() =>
    this.step() === 'review' && !!this.check() && this.check()!.errors.length === 0
    && (!this.editing() || this.hasChanges())
    && this.confirmed() && !this.publishing());

  isUpcoming(f: CinemaFunction) {
    return isUpcoming(f.startTime, this.now());
  }

  ngOnInit() {
    this.loadFunctions();
    forkJoin({ movies: this.movieService.getMovies(), rooms: this.roomService.getRooms() }).subscribe({
      next: ({ movies, rooms }) => {
        this.movies.set(movies);
        this.rooms.set(rooms);
      },
      error: (err) => {
        console.error('Error trayendo películas/salas:', err);
        this.optionsError.set(true);
      }
    });
  }

  loadFunctions() {
    this.loading.set(true);
    this.loadError.set(false);
    this.functionService.getAllFunctions().subscribe({
      next: (data) => {
        this.functions.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error trayendo funciones:', err);
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  isPast(f: CinemaFunction) {
    return new Date(f.startTime).getTime() < Date.now();
  }

  formatPrice(price: number) {
    return formatPrice(price);
  }

  formatDate(iso: string) {
    return new Date(iso).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
  }

  private isoStart() {
    const s = this.startTime();
    return s.length === 16 ? s + ':00' : s;
  }

  // Any edit invalidates a previous review.
  private invalidate() {
    this.check.set(null);
    this.confirmed.set(false);
    this.reviewError.set(null);
    this.step.set('form');
  }

  onMovie(v: string) { this.movieId.set(v === '' ? null : Number(v)); this.invalidate(); }
  onRoom(v: string) { this.roomId.set(v === '' ? null : Number(v)); this.invalidate(); }
  onStart(v: string) { this.startTime.set(v); this.invalidate(); }
  onPrice(v: string) { this.price.set(v === '' ? null : Number(v)); this.invalidate(); }

  review() {
    if (!this.valid() || this.checking()) return;
    this.checking.set(true);
    this.message.set(null);
    this.invalidate();
    const editingId = this.editing()?.id;
    this.functionService.checkFunction({
      movieId: this.movieId() as number,
      roomId: this.roomId() as number,
      startTime: this.isoStart(),
      price: this.price() as number,
      ...(editingId !== undefined ? { functionId: editingId } : {})
    }).subscribe({
      next: (res) => {
        this.check.set(res);
        this.checking.set(false);
        this.step.set('review');
      },
      error: (err) => {
        this.checking.set(false);
        this.message.set({ type: 'error', text: extractErrorMessage(err, 'No pudimos verificar los datos. Intentá de nuevo.') });
      }
    });
  }

  openForm() {
    if (this.publishing() || this.checking()) return;
    this.resetForm();
    this.formOpen.set(true);
    this.focusField('fn-movie');
  }

  cancelForm() {
    if (this.publishing() || this.checking()) return;
    this.resetForm();
    this.formOpen.set(false);
  }

  startEdit(f: CinemaFunction) {
    if (this.publishing() || this.checking() || !this.isUpcoming(f)) return;
    this.resetForm();
    this.message.set(null);
    this.editing.set(f);
    this.movieId.set(f.movie.id);
    this.roomId.set(f.room.id);
    this.startTime.set(toLocalInput(new Date(f.startTime)));
    this.price.set(f.price);
    this.formOpen.set(true);
    this.focusField('fn-movie');
  }

  private resetForm() {
    this.editing.set(null);
    this.movieId.set(null);
    this.roomId.set(null);
    this.startTime.set('');
    this.price.set(null);
    this.invalidate();
  }

  backToEdit() {
    if (this.publishing()) return;
    this.invalidate();
    this.focusField('fn-review');
  }

  publish() {
    if (!this.canPublish()) return;
    this.publishing.set(true);
    this.reviewError.set(null);
    const editingId = this.editing()?.id;
    if (editingId !== undefined) {
      this.functionService.updateFunction(editingId, {
        movieId: this.movieId() as number,
        roomId: this.roomId() as number,
        startTime: this.isoStart(),
        price: this.price() as number
      }).subscribe({
        next: () => {
          this.publishing.set(false);
          this.resetForm();
          this.formOpen.set(false);
          this.message.set({ type: 'success', text: 'Función actualizada.' });
          this.loadFunctions();
        },
        error: (err) => {
          this.publishing.set(false);
          if (err?.status === 404) {
            this.resetForm();
            this.formOpen.set(false);
            this.message.set({ type: 'error', text: 'La función ya no existe.' });
            this.loadFunctions();
          } else {
            this.reviewError.set(extractErrorMessage(err, 'No pudimos guardar los cambios. Intentá de nuevo.'));
          }
        }
      });
      return;
    }
    this.functionService.createFunction(this.movieId() as number, this.roomId() as number, {
      startTime: this.isoStart(),
      price: this.price() as number
    }).subscribe({
      next: () => {
        this.publishing.set(false);
        this.resetForm();
        this.formOpen.set(false);
        this.message.set({ type: 'success', text: 'Función publicada.' });
        this.loadFunctions();
      },
      error: (err) => {
        this.publishing.set(false);
        this.reviewError.set(extractErrorMessage(err, 'No pudimos publicar la función. Intentá de nuevo.'));
      }
    });
  }

  /** Phone menu entries; mirror the availability of the desktop Editar/Eliminar buttons. */
  rowActions(f: CinemaFunction): RowAction[] {
    const busy = this.deletingId() !== null;
    const actions: RowAction[] = [];
    if (this.isUpcoming(f)) {
      actions.push({ id: 'editar', label: 'Editar', disabled: busy || this.publishing() || this.checking() });
    }
    actions.push({ id: 'eliminar', label: 'Eliminar', tone: 'danger', disabled: busy });
    return actions;
  }

  onRowAction(f: CinemaFunction, id: string) {
    if (id === 'editar') this.startEdit(f);
    else if (id === 'eliminar') this.askDelete(f.id);
  }

  askDelete(id: number) {
    const target = this.functions().find(f => f.id === id) ?? null;
    this.impactSub?.unsubscribe();
    this.impactSub = null;
    this.deleteImpact.set(null);
    this.impactFailed.set(false);
    this.deleteTarget.set(target);
    if (!target) return;
    this.impactLoading.set(true);
    this.impactSub = this.functionService.getImpact(id).subscribe({
      next: (impact) => {
        this.deleteImpact.set(impact);
        this.impactLoading.set(false);
      },
      error: (err) => {
        this.impactLoading.set(false);
        if (err?.status === 404) {
          this.deleteTarget.set(null);
          this.functions.update(list => list.filter(f => f.id !== id));
          this.message.set({ type: 'error', text: 'La función ya no existe.' });
        } else {
          this.impactFailed.set(true);
        }
      }
    });
  }

  cancelDelete() {
    if (this.deletingId() !== null) return;
    this.impactSub?.unsubscribe();
    this.impactSub = null;
    this.impactLoading.set(false);
    this.deleteTarget.set(null);
  }

  confirmDelete(id: number) {
    if (this.deletingId() !== null) return;
    if (this.impactLoading()) return;
    const sold = this.deleteImpact()?.ticketsSold ?? 0;
    this.deletingId.set(id);
    this.message.set(null);
    this.functionService.deleteFunction(id).subscribe({
      next: () => {
        this.functions.update(list => list.filter(f => f.id !== id));
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const text = sold > 0
          ? `Función eliminada junto con ${sold} ${sold === 1 ? 'entrada vendida' : 'entradas vendidas'}.`
          : 'Función eliminada.';
        this.message.set({ type: 'success', text });
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const text = err?.status === 404
          ? 'La función ya no existe.'
          : extractErrorMessage(err, 'No pudimos eliminar la función. Intentá de nuevo.');
        this.message.set({ type: 'error', text });
        if (err?.status === 404) this.functions.update(list => list.filter(f => f.id !== id));
      }
    });
  }
}
