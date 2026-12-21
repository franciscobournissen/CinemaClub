import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { TicketResponse } from '../../models/ticket.model';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

@Component({
  selector: 'app-mis-tickets',
  standalone: true,
  imports: [RouterLink, RoomLabelPipe],
  templateUrl: './mis-tickets.html',
  styleUrls: ['./mis-tickets.css']
})
export class MisTicketsComponent implements OnInit {
  private auth = inject(AuthService);
  private ticketService = inject(TicketService);

  tickets = signal<TicketResponse[]>([]);
  loading = signal(true);
  error = signal(false);

  /** Newest purchase first. */
  sortedTickets = computed(() =>
    [...this.tickets()].sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.ticketId - a.ticketId)
  );

  /** Stub parts for a purchase date, formatted for es-AR; `full` is for screen readers. */
  dateParts(iso: string) {
    const date = new Date(iso);
    const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', o).format(date);
    return {
      day: fmt({ day: 'numeric' }),
      month: fmt({ month: 'short' }).replace('.', ''),
      time: fmt({ hour: '2-digit', minute: '2-digit', hour12: false }),
      full: fmt({ dateStyle: 'full', timeStyle: 'short' })
    };
  }

  ngOnInit() {
    const user = this.auth.user();
    if (!user) {
      this.loading.set(false);
      return;
    }
    this.ticketService.getTicketsByUser(user.userId).subscribe({
      next: (data) => {
        this.tickets.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Error trayendo tickets:', err);
        this.error.set(true);
        this.loading.set(false);
      }
    });
  }
}
