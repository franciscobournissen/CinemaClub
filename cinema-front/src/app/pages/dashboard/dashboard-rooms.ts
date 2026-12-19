import { Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

import { RoomOccupancy } from '../../models/ticket.model';
import { RoomLabelPipe } from '../../pipes/room-label.pipe';

@Component({
  selector: 'app-dashboard-rooms',
  standalone: true,
  imports: [DecimalPipe, RoomLabelPipe],
  templateUrl: './dashboard-rooms.html',
  styleUrls: ['./dashboard-rooms.css']
})
export class DashboardRoomsComponent {
  rooms = input.required<RoomOccupancy[]>();
}
