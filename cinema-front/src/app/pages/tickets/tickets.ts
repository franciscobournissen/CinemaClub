import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';

import { CinemaFunction } from '../../models/cinema-function.model';
import { TicketResponse } from '../../models/ticket.model';
import { ApiError } from '../../models/api-error.model';
import { isSeatDisabled } from '../../utils/room-capacity';
import { NOW, isUpcoming } from '../../utils/function-time';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

interface Seat {
  row: number;
  col: number;
}

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [DatePipe, RoomLabelPipe],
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
  selectedSeat = signal<Seat | null>(null);
  occupiedSeats = signal<Set<string>>(new Set());

  myTickets = signal<TicketResponse[]>([]);
  loadingTickets = signal(false);
  buying = signal(false);
  occupiedSeatsError = signal(false);
  unavailableNotice = signal(false);
  message = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  selectedFunction = computed(() =>
    this.functions().find(f => f.id === this.selectedFunctionId()) ?? null
  );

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

    const user = this.auth.user();
    if (user) {
      this.loadMyTickets(user.userId);
    }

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
    this.selectedSeat.set(null);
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
        this.occupiedSeats.set(new Set(seats.map(s => this.seatKey(s.rowNumber, s.colNumber))));
      },
      error: (err) => {
        if (!isLatest()) return;
        console.error('Error trayendo asientos ocupados:', err);
        this.occupiedSeatsError.set(true);
      }
    });
  }

  loadMyTickets(userId: number) {
    this.loadingTickets.set(true);
    this.ticketService.getTicketsByUser(userId).subscribe({
      next: (data) => {
        this.myTickets.set(data);
        this.loadingTickets.set(false);
      },
      error: (err) => {
        console.error('Error trayendo tickets:', err);
        this.loadingTickets.set(false);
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
    const seat = this.selectedSeat();
    return !!seat && seat.row === row && seat.col === col;
  }

  selectSeat(row: number, col: number) {
    if (this.isOccupied(row, col) || this.isDisabledSeat(row, col)) {
      return;
    }
    this.selectedSeat.set({ row, col });
    this.message.set(null);
  }

  confirmPurchase() {
    if (this.buying()) return;
    const functionId = this.selectedFunctionId();
    const userId = this.auth.user()?.userId ?? null;
    const seat = this.selectedSeat();

    if (functionId === null || userId === null || seat === null) {
      this.message.set({ type: 'error', text: 'Elegí función y asiento antes de comprar.' });
      return;
    }

    this.buying.set(true);
    this.message.set(null);

    this.ticketService.buyTicket({
      userId,
      functionId,
      rowNumber: seat.row,
      colNumber: seat.col
    }).subscribe({
      next: () => {
        this.buying.set(false);
        this.message.set({
          type: 'success',
          text: `¡Entrada comprada! Fila ${seat.row}, Columna ${seat.col}.`
        });
        this.markOccupied(seat.row, seat.col);
        this.selectedSeat.set(null);
        this.loadOccupiedSeats(functionId);
        this.loadMyTickets(userId);
      },
      error: (err: HttpErrorResponse) => {
        this.buying.set(false);
        const apiError = err.error as ApiError | undefined;

        // El backend usa 409 para dos casos: asiento tomado (mensaje que empieza
        // con "¡Bloqueado!") y función ya comenzada/terminada (cualquier otro 409).
        const seatTaken = err.status === 409 && (apiError?.error ?? '').startsWith('¡Bloqueado!');
        const functionStarted = err.status === 409 && !seatTaken;

        if (seatTaken) {
          this.selectedSeat.set(null);
          this.loadOccupiedSeats(functionId);
        } else if (functionStarted) {
          this.selectedSeat.set(null);
          this.loadFunctions(() => {
            if (this.selectedFunctionId() === functionId && !this.functions().some(f => f.id === functionId)) {
              // La función ya no es reservable: se limpia sin borrar el mensaje de error.
              this.selectedFunctionId.set(null);
              this.occupiedSeats.set(new Set());
              this.occupiedSeatsError.set(false);
            }
          });
        }

        const text = err.status === 403
          ? 'No tenés permiso para realizar esta compra.'
          : apiError?.error ?? 'No se pudo comprar la entrada. Probá de nuevo.';
        if (err.status !== 401) {
          this.message.set({ type: 'error', text });
        }
      }
    });
  }

  private markOccupied(row: number, col: number) {
    const next = new Set(this.occupiedSeats());
    next.add(this.seatKey(row, col));
    this.occupiedSeats.set(next);
  }
}
