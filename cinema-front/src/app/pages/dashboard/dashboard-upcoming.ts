import { Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

import { FunctionOccupancy } from '../../models/ticket.model';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

@Component({
  selector: 'app-dashboard-upcoming',
  standalone: true,
  imports: [DecimalPipe, RoomLabelPipe],
  templateUrl: './dashboard-upcoming.html',
  styleUrls: ['./dashboard-upcoming.css']
})
export class DashboardUpcomingComponent {
  functions = input.required<(FunctionOccupancy & { lowSales: boolean })[]>();

  whenText(startTime: string): string {
    return new Date(startTime).toLocaleString('es-AR', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
  }
}
