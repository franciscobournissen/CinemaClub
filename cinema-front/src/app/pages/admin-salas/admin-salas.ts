import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';

import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog';
import { Subscription } from 'rxjs';
import { RoomService } from '../../services/room.service';
import { CinemaRoom, RoomImpact, SeatPosition, MAX_COLS, MAX_NAME, MAX_ROWS } from '../../models/cinema-room.model';
import { extractErrorMessage } from '../../models/api-error.model';
import { RowAction, RowActionsMenuComponent } from '../../shared/row-actions/row-actions-menu';
import { CompactViewport } from '../../shared/viewport/compact-viewport';
import { roomCapacity } from '../../utils/room-capacity';

@Component({
  selector: 'app-admin-salas',
  standalone: true,
  imports: [ConfirmDialogComponent, RowActionsMenuComponent],
  templateUrl: './admin-salas.html',
  styleUrls: ['./admin-salas.css']
})
export class AdminSalasComponent implements OnInit {

  private roomService = inject(RoomService);

  readonly compact = inject(CompactViewport).compact;

  readonly maxRows = MAX_ROWS;
  readonly maxCols = MAX_COLS;
  readonly maxName = MAX_NAME;

  private injector = inject(Injector);

  private focusField(id: string) {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  rooms = signal<CinemaRoom[]>([]);
  formOpen = signal(false);
  loading = signal(true);
  loadError = signal(false);

  name = signal('');
  rows = signal<number | null>(null);
  cols = signal<number | null>(null);
  editing = signal<CinemaRoom | null>(null);
  /** Selección cruda: conserva butacas fuera de las dimensiones mientras se tipea; solo se muestra/envía la parte dentro. */
  private disabledRaw = signal<SeatPosition[]>([]);

  saving = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  /** Sala pendiente de confirmación de borrado (abre el modal). */
  deleteTarget = signal<CinemaRoom | null>(null);
  /** Impacto del borrado (funciones y entradas en cascada); null mientras carga o si falló. */
  deleteImpact = signal<RoomImpact | null>(null);
  impactLoading = signal(false);
  impactFailed = signal(false);
  private impactSub: Subscription | null = null;
  deletingId = signal<number | null>(null);

  private static inRange(v: number | null, max: number): boolean {
    return v !== null && Number.isInteger(v) && v >= 1 && v <= max;
  }

  valid = computed(() => {
    const n = this.name().trim();
    return n.length > 0 && n.length <= MAX_NAME
      && AdminSalasComponent.inRange(this.rows(), MAX_ROWS)
      && AdminSalasComponent.inRange(this.cols(), MAX_COLS);
  });

  private dimsValid = computed(() =>
    AdminSalasComponent.inRange(this.rows(), MAX_ROWS) && AdminSalasComponent.inRange(this.cols(), MAX_COLS));

  /** Butacas inhabilitadas que caen dentro de las dimensiones actuales. */
  disabledSeats = computed(() => {
    if (!this.dimsValid()) return [];
    const r = this.rows() as number;
    const c = this.cols() as number;
    return this.disabledRaw().filter(s => s.rowNumber <= r && s.colNumber <= c);
  });

  seatRows = computed(() => this.dimsValid() ? Array.from({ length: this.rows() as number }, (_, i) => i + 1) : []);
  seatCols = computed(() => this.dimsValid() ? Array.from({ length: this.cols() as number }, (_, i) => i + 1) : []);

  capacity = computed(() => this.dimsValid()
    ? roomCapacity({ totalRows: this.rows() as number, totalCols: this.cols() as number, disabledSeats: this.disabledSeats() })
    : 0);

  roomCapacity = roomCapacity;

  rowActions(_room: CinemaRoom): RowAction[] {
    const disabled = this.deletingId() !== null || this.saving();
    return [
      { id: 'editar', label: 'Editar', disabled },
      { id: 'eliminar', label: 'Eliminar', tone: 'danger', disabled }
    ];
  }

  onRowAction(room: CinemaRoom, id: string) {
    if (id === 'editar') this.startEdit(room);
    else if (id === 'eliminar') this.askDelete(room.id);
  }

  disabledCount(room: CinemaRoom): number {
    return room.disabledSeats?.length ?? 0;
  }

  isDisabled(row: number, col: number): boolean {
    return this.disabledSeats().some(s => s.rowNumber === row && s.colNumber === col);
  }

  toggleSeat(row: number, col: number) {
    if (this.isDisabled(row, col)) {
      this.disabledRaw.update(list => list.filter(s => !(s.rowNumber === row && s.colNumber === col)));
    } else {
      this.disabledRaw.update(list => [...list, { rowNumber: row, colNumber: col }]);
    }
  }

  clearDisabled() {
    this.disabledRaw.set([]);
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.loadError.set(false);
    this.roomService.getRooms().subscribe({
      next: (data) => {
        this.rooms.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error trayendo salas:', err);
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  onRowsInput(value: string) {
    this.rows.set(value === '' ? null : Number(value));
  }

  onColsInput(value: string) {
    this.cols.set(value === '' ? null : Number(value));
  }

  /** "Nueva sala" is hidden while the form is open, so this always starts from create mode with empty values. */
  openForm() {
    this.resetForm();
    this.formOpen.set(true);
    this.focusField('room-name');
  }

  startEdit(room: CinemaRoom) {
    this.formOpen.set(true);
    this.focusField('room-name');
    this.editing.set(room);
    this.name.set(room.name);
    this.rows.set(room.totalRows);
    this.cols.set(room.totalCols);
    this.disabledRaw.set((room.disabledSeats ?? []).map(s => ({ rowNumber: s.rowNumber, colNumber: s.colNumber })));
    this.message.set(null);
  }

  /** Closes the form (create or edit mode) and discards its values. */
  cancelEdit() {
    this.resetForm();
    this.message.set(null);
  }

  private resetForm() {
    this.formOpen.set(false);
    this.editing.set(null);
    this.name.set('');
    this.rows.set(null);
    this.cols.set(null);
    this.disabledRaw.set([]);
  }

  save() {
    if (!this.valid() || this.saving()) return;
    const body = {
      name: this.name().trim(),
      totalRows: this.rows() as number,
      totalCols: this.cols() as number,
      disabledSeats: this.disabledSeats()
    };
    const current = this.editing();
    this.saving.set(true);
    this.message.set(null);
    if (current) {
      this.roomService.updateRoom(current.id, body).subscribe({
        next: (saved) => {
          this.rooms.update(list => list.map(r => (r.id === saved.id ? saved : r)));
          this.resetForm();
          this.saving.set(false);
          this.message.set({ type: 'success', text: 'Sala actualizada.' });
        },
        error: (err) => this.onSaveError(err, 'No pudimos actualizar la sala. Intentá de nuevo.')
      });
    } else {
      this.roomService.createRoom(body).subscribe({
        next: (saved) => {
          this.rooms.update(list => [...list, saved]);
          this.resetForm();
          this.saving.set(false);
          this.message.set({ type: 'success', text: 'Sala creada.' });
        },
        error: (err) => this.onSaveError(err, 'No pudimos crear la sala. Intentá de nuevo.')
      });
    }
  }

  private onSaveError(err: unknown, fallback: string) {
    this.saving.set(false);
    this.message.set({ type: 'error', text: extractErrorMessage(err, fallback) });
  }

  askDelete(id: number) {
    const target = this.rooms().find(r => r.id === id) ?? null;
    this.impactSub?.unsubscribe();
    this.impactSub = null;
    this.deleteImpact.set(null);
    this.impactFailed.set(false);
    this.deleteTarget.set(target);
    if (!target) return;
    this.impactLoading.set(true);
    this.impactSub = this.roomService.getImpact(id).subscribe({
      next: (impact) => {
        this.deleteImpact.set(impact);
        this.impactLoading.set(false);
      },
      error: (err) => {
        this.impactLoading.set(false);
        if (err?.status === 404) {
          this.deleteTarget.set(null);
          this.rooms.update(list => list.filter(r => r.id !== id));
          if (this.editing()?.id === id) this.resetForm();
          this.message.set({ type: 'error', text: 'La sala ya no existe.' });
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
    const impact = this.deleteImpact();
    this.deletingId.set(id);
    this.message.set(null);
    this.roomService.deleteRoom(id).subscribe({
      next: () => {
        this.rooms.update(list => list.filter(r => r.id !== id));
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        if (this.editing()?.id === id) this.resetForm();
        const parts: string[] = [];
        if (impact && impact.functions > 0) parts.push(`${impact.functions} ${impact.functions === 1 ? 'función' : 'funciones'}`);
        if (impact && impact.ticketsSold > 0) parts.push(`${impact.ticketsSold} ${impact.ticketsSold === 1 ? 'entrada vendida' : 'entradas vendidas'}`);
        const text = parts.length ? `Sala eliminada junto con ${parts.join(' y ')}.` : 'Sala eliminada.';
        this.message.set({ type: 'success', text });
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteTarget.set(null);
        const gone = err?.status === 404;
        const text = gone
          ? 'La sala ya no existe.'
          : extractErrorMessage(err, 'No pudimos eliminar la sala. Intentá de nuevo.');
        this.message.set({ type: 'error', text });
        if (gone) {
          this.rooms.update(list => list.filter(r => r.id !== id));
          if (this.editing()?.id === id) this.resetForm();
        }
      }
    });
  }
}
