import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';

import { CinemaFunction } from '../../models/cinema-function.model';
import { extractErrorMessage } from '../../models/api-error.model';
import { formatPrice } from '../../utils/price';
import { isSeatDisabled } from '../../utils/room-capacity';
import { NOW, isUpcoming } from '../../utils/function-time';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';
import { PricePipe } from '../../pipes/price.pipe';
import { PosterComponent } from '../../shared/poster/poster';

interface Seat {
  row: number;
  col: number;
}

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [DatePipe, RoomLabelPipe, PricePipe, RouterLink, PosterComponent],
  templateUrl: './tickets.html',
  styleUrls: ['./tickets.css']
})
export class TicketsComponent implements OnInit {

  private route = inject(ActivatedRoute);
  private functionService = inject(FunctionService);
  private auth = inject(AuthService);
  private ticketService = inject(TicketService);
  private now = inject(NOW);
  private destroyRef = inject(DestroyRef);
  private seatsRequestSeq = 0;
  private requestedId: number | null = null;
  private functionsLoaded = false;

  functions = signal<CinemaFunction[]>([]);
  currentUser = this.auth.user;

  selectedFunctionId = signal<number | null>(null);
  /** Selected seats as "row,col" keys (same format as occupiedSeats). */
  private selectedKeys = signal<Set<string>>(new Set());
  occupiedSeats = signal<Set<string>>(new Set());

  buying = signal(false);
  occupiedSeatsError = signal(false);
  unavailableNotice = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  selectedFunction = computed(() =>
    this.functions().find(f => f.id === this.selectedFunctionId()) ?? null
  );

  /** Selected seats ordered by row, then column. */
  selectedSeats = computed<Seat[]>(() =>
    [...this.selectedKeys()]
      .map(k => { const [row, col] = k.split(',').map(Number); return { row, col }; })
      .sort((a, b) => a.row - b.row || a.col - b.col)
  );

  selectedCount = computed(() => this.selectedKeys().size);

  subtotal = computed(() => (this.selectedFunction()?.price ?? 0) * this.selectedCount());

  seatRows = computed(() => {
    const room = this.selectedFunction()?.room;
    return room ? Array.from({ length: room.totalRows }, (_, i) => i + 1) : [];
  });

  seatCols = computed(() => {
    const room = this.selectedFunction()?.room;
    return room ? Array.from({ length: room.totalCols }, (_, i) => i + 1) : [];
  });

  ngOnInit() {
    this.loadFunctions(() => {
      this.functionsLoaded = true;
      this.applyRequested();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const fid = params.get('functionId');
      this.requestedId = fid ? Number(fid) : null;
      if (this.functionsLoaded) {
        this.applyRequested();
      }
    });
  }

  /** Trae todas las funciones y se queda solo con las próximas. */
  private loadFunctions(done?: () => void) {
    this.functionService.getAllFunctions().subscribe({
      next: (data) => {
        this.functions.set(data.filter(f => isUpcoming(f.startTime, this.now())));
        done?.();
      },
      error: (err) => console.error('Error trayendo funciones:', err)
    });
  }

  /** Preselecciona la función pedida por URL solo si sigue disponible. */
  private applyRequested() {
    const id = this.requestedId;
    const available = id !== null && this.functions().some(f => f.id === id);
    this.selectFunction(available ? id : null);
    this.unavailableNotice.set(id !== null && !available);
  }

  onFunctionChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    this.selectFunction(value ? Number(value) : null);
  }

  selectFunction(id: number | null) {
    this.unavailableNotice.set(false);
    this.selectedFunctionId.set(id);
    this.selectedKeys.set(new Set());
    this.occupiedSeats.set(new Set());
    this.message.set(null);
    this.occupiedSeatsError.set(false);
    this.seatsRequestSeq++; // invalida cualquier respuesta en vuelo
    if (id !== null) {
      this.loadOccupiedSeats(id);
    }
  }

  private loadOccupiedSeats(functionId: number) {
    const token = ++this.seatsRequestSeq;
    const isLatest = () => token === this.seatsRequestSeq && this.selectedFunctionId() === functionId;
    this.functionService.getOccupiedSeats(functionId).subscribe({
      next: (seats) => {
        if (!isLatest()) return; // respuesta vieja
        this.occupiedSeatsError.set(false);
        const occupied = new Set(seats.map(s => this.seatKey(s.rowNumber, s.colNumber)));
        this.occupiedSeats.set(occupied);
        // Drop selected seats that someone else took, keep the rest.
        const kept = [...this.selectedKeys()].filter(k => !occupied.has(k));
        if (kept.length !== this.selectedKeys().size) {
          this.selectedKeys.set(new Set(kept));
        }
      },
      error: (err) => {
        if (!isLatest()) return;
        console.error('Error trayendo asientos ocupados:', err);
        this.occupiedSeatsError.set(true);
      }
    });
  }

  seatKey(row: number, col: number): string {
    return `${row},${col}`;
  }

  isOccupied(row: number, col: number): boolean {
    return this.occupiedSeats().has(this.seatKey(row, col));
  }

  isDisabledSeat(row: number, col: number): boolean {
    const room = this.selectedFunction()?.room;
    return !!room && isSeatDisabled(room, row, col);
  }

  isSelected(row: number, col: number): boolean {
    return this.selectedKeys().has(this.seatKey(row, col));
  }

  seatLabel(row: number, col: number): string {
    const base = `Fila ${row}, asiento ${col}`;
    if (this.isDisabledSeat(row, col)) return `${base}, fuera de servicio`;
    if (this.isOccupied(row, col)) return `${base}, ocupado`;
    return this.isSelected(row, col) ? `${base}, seleccionado` : base;
  }

  /** Select a free seat or deselect an already selected one. */
  toggleSeat(row: number, col: number) {
    if (this.isOccupied(row, col) || this.isDisabledSeat(row, col)) {
      return;
    }
    const next = new Set(this.selectedKeys());
    const key = this.seatKey(row, col);
    if (!next.delete(key)) {
      next.add(key);
    }
    this.selectedKeys.set(next);
    this.message.set(null);
  }

  clearSelection() {
    this.selectedKeys.set(new Set());
  }

  buyLabel(): string {
    const n = this.selectedCount();
    if (n === 0) return 'Elegí tus butacas';
    return `Comprar ${n} ${n === 1 ? 'entrada' : 'entradas'} · ${formatPrice(this.subtotal())}`;
  }

  confirmPurchase() {
    if (this.buying()) return;
    const functionId = this.selectedFunctionId();
    const userId = this.auth.user()?.userId ?? null;
    const seats = this.selectedSeats();

    if (functionId === null || userId === null || seats.length === 0) {
      this.message.set({ type: 'error', text: 'Elegí función y asiento antes de comprar.' });
      return;
    }

    this.buying.set(true);
    this.message.set(null);

    this.ticketService.buyTickets({
      userId,
      functionId,
      seats: seats.map(s => ({ rowNumber: s.row, colNumber: s.col }))
    }).subscribe({
      next: (res) => {
        this.buying.set(false);
        const n = seats.length;
        this.message.set({
          type: 'success',
          text: `¡Compra realizada! ${n} ${n === 1 ? 'entrada' : 'entradas'} por ${formatPrice(res.totalPaid)}.`
        });
        const next = new Set(this.occupiedSeats());
        seats.forEach(s => next.add(this.seatKey(s.row, s.col)));
        this.occupiedSeats.set(next);
        this.selectedKeys.set(new Set());
        this.loadOccupiedSeats(functionId);
      },
      error: (err: HttpErrorResponse) => {
        this.buying.set(false);
        const serverText = extractErrorMessage(err, '');

        // The backend uses 409 for two cases: seat(s) taken (message starts with
        // "¡Bloqueado!") and function already started (any other 409).
        const seatTaken = err.status === 409 && serverText.startsWith('¡Bloqueado!');
        const functionStarted = err.status === 409 && !seatTaken;

        if (seatTaken) {
          // Reload; the load prunes now-occupied seats from the selection and keeps the rest.
          this.loadOccupiedSeats(functionId);
        } else if (functionStarted) {
          this.selectedKeys.set(new Set());
          this.loadFunctions(() => {
            if (this.selectedFunctionId() === functionId && !this.functions().some(f => f.id === functionId)) {
              // The function is no longer bookable: clear it without wiping the error message.
              this.selectedFunctionId.set(null);
              this.occupiedSeats.set(new Set());
              this.occupiedSeatsError.set(false);
            }
          });
        }

        const text = err.status === 403
          ? 'No tenés permiso para realizar esta compra.'
          : extractErrorMessage(err, 'No pudimos completar la compra. Intentá de nuevo.');
        if (err.status !== 401) {
          this.message.set({ type: 'error', text });
        }
      }
    });
  }
}
