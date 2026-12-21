import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { TicketResponse } from '../../models/ticket.model';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';
import { PosterComponent } from '../../shared/poster/poster';
import { NOW, isUpcoming } from '../../utils/function-time';

/** Function start; falls back to the purchase date for payloads without a showtime. */
const startOf = (t: TicketResponse) => t.functionStartTime || t.purchaseDate;

@Component({
  selector: 'app-mis-tickets',
  standalone: true,
  imports: [RouterLink, RoomLabelPipe, PosterComponent, NgTemplateOutlet],
  templateUrl: './mis-tickets.html',
  styleUrls: ['./mis-tickets.css']
})
export class MisTicketsComponent implements OnInit {
  private auth = inject(AuthService);
  private ticketService = inject(TicketService);
  private now = inject(NOW);

  tickets = signal<TicketResponse[]>([]);
  loading = signal(true);
  error = signal(false);

  /** Functions that have not started yet, the next one first. */
  upcoming = computed(() => {
    const now = this.now();
    return this.tickets()
      .filter(t => isUpcoming(startOf(t), now))
      .sort((a, b) => startOf(a).localeCompare(startOf(b)) || a.ticketId - b.ticketId);
  });

  /** Functions already started, the most recent first. */
  past = computed(() => {
    const now = this.now();
    return this.tickets()
      .filter(t => !isUpcoming(startOf(t), now))
      .sort((a, b) => startOf(b).localeCompare(startOf(a)) || b.ticketId - a.ticketId);
  });

  /** Stub parts for an ISO date, formatted for es-AR; `full` is for screen readers. */
  dateParts(iso: string) {
    const date = new Date(iso);
    const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', o).format(date);
    return {
      day: fmt({ day: 'numeric' }),
      month: fmt({ month: 'short' }).replace('.', ''),
      time: fmt({ hour: '2-digit', minute: '2-digit', hour12: false }),
      full: fmt({ dateStyle: 'full', timeStyle: 'short' }),
      /** "19 dic 2026, 00:40" */
      short: `${fmt({ day: 'numeric' })} ${fmt({ month: 'short' }).replace('.', '')} ${fmt({ year: 'numeric' })}, ${fmt({ hour: '2-digit', minute: '2-digit', hour12: false })}`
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
