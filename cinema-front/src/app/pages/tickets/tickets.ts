import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { FunctionService } from '../../services/function.service';
import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';

import { CinemaFunction } from '../../models/cinema-function.model';
import { TicketResponse } from '../../models/ticket.model';
import { ApiError } from '../../models/api-error.model';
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

  functions = signal<CinemaFunction[]>([]);
  currentUser = this.auth.user;

  selectedFunctionId = signal<number | null>(null);
  selectedSeat = signal<Seat | null>(null);
  occupiedSeats = signal<Set<string>>(new Set());

  myTickets = signal<TicketResponse[]>([]);
  loadingTickets = signal(false);
  buying = signal(false);
  occupiedSeatsError = signal(false);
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
    this.functionService.getAllFunctions().subscribe({
      next: (data) => this.functions.set(data),
      error: (err) => console.error('Error trayendo funciones:', err)
    });

    const user = this.auth.user();
    if (user) {
      this.loadMyTickets(user.userId);
    }

    this.route.queryParamMap.subscribe(params => {
      const fid = params.get('functionId');
      this.selectFunction(fid ? Number(fid) : null);
    });
  }

  onFunctionChange(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    this.selectFunction(value ? Number(value) : null);
  }

  selectFunction(id: number | null) {
    this.selectedFunctionId.set(id);
    this.selectedSeat.set(null);
    this.occupiedSeats.set(new Set());
    this.message.set(null);
    this.occupiedSeatsError.set(false);
    if (id !== null) {
      this.loadOccupiedSeats(id);
    }
  }

  private loadOccupiedSeats(functionId: number) {
    this.functionService.getOccupiedSeats(functionId).subscribe({
      next: (seats) => {
        if (this.selectedFunctionId() !== functionId) return; // respuesta vieja
        this.occupiedSeatsError.set(false);
        this.occupiedSeats.set(new Set(seats.map(s => this.seatKey(s.rowNumber, s.colNumber))));
      },
      error: (err) => {
        if (this.selectedFunctionId() !== functionId) return;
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

  isSelected(row: number, col: number): boolean {
    const seat = this.selectedSeat();
    return !!seat && seat.row === row && seat.col === col;
  }

  selectSeat(row: number, col: number) {
    if (this.isOccupied(row, col)) {
      return;
    }
    this.selectedSeat.set({ row, col });
    this.message.set(null);
  }

  confirmPurchase() {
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

        if (err.status === 409) {
          this.selectedSeat.set(null);
          this.loadOccupiedSeats(functionId);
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
