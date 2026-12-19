import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { TicketService } from '../../services/ticket.service';
import { TicketResponse } from '../../models/ticket.model';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

@Component({
  selector: 'app-mis-tickets',
  standalone: true,
  imports: [DatePipe, RouterLink, RoomLabelPipe],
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
