import { Component, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';

import { CinemaFunction } from '../../models/cinema-function.model';
import { SalesSummary } from '../../models/ticket.model';

@Component({
  selector: 'app-dashboard-summary',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './dashboard-summary.html',
  styleUrls: ['./dashboard-summary.css']
})
export class DashboardSummaryComponent {
  summary = input.required<SalesSummary | null>();
  moviesCount = input.required<number>();
  upcomingCount = input.required<number>();
  roomsCount = input.required<number>();
  usersCount = input.required<number>();
  nextFunction = input.required<CinemaFunction | null>();
}
