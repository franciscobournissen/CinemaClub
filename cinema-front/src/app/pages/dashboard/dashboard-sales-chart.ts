import { Component, input } from '@angular/core';

import { DailySales } from '../../models/ticket.model';

@Component({
  selector: 'app-dashboard-sales-chart',
  standalone: true,
  imports: [],
  templateUrl: './dashboard-sales-chart.html',
  styleUrls: ['./dashboard-sales-chart.css']
})
export class DashboardSalesChartComponent {
  hasDailySales = input.required<boolean>();
  dailyBars = input.required<(DailySales & { pct: number; label: string; money: string })[]>();
}
