import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-cuenta',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './cuenta.html',
  styleUrls: ['./cuenta.css']
})
export class CuentaComponent {
  auth = inject(AuthService);
}
