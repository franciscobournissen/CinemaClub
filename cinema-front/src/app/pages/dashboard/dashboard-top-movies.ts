import { Component, input } from '@angular/core';

import { MovieSales } from '../../models/ticket.model';

@Component({
  selector: 'app-dashboard-top-movies',
  standalone: true,
  imports: [],
  templateUrl: './dashboard-top-movies.html',
  styleUrls: ['./dashboard-top-movies.css']
})
export class DashboardTopMoviesComponent {
  topMovies = input.required<(MovieSales & { rank: number; pct: number; money: string })[]>();
}
