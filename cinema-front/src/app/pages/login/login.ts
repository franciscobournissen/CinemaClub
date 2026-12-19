import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { extractErrorMessage } from '../../models/api-error.model';
import { safeReturnUrl } from '../../utils/safe-url';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  email = '';
  password = '';
  loading = signal(false);
  error = signal<string | null>(null);
  expired = signal(this.route.snapshot.queryParamMap.get('expired') === '1');

  passwordChanged = signal(this.route.snapshot.queryParamMap.get('passwordChanged') === '1');

  submit() {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.auth.login({ email: this.email.trim(), password: this.password }).subscribe({
      next: (res) => {
        const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
        this.router.navigateByUrl(returnUrl ?? (res.role === 'ADMIN' ? '/admin' : '/'));
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.expired.set(false);
        this.passwordChanged.set(false);
        // Shows the server text as is: 401 (wrong credentials) and 429 (too many attempts) carry their own message.
        this.error.set(extractErrorMessage(err, 'No se pudo iniciar sesión. Probá de nuevo.'));
      }
    });
  }
}
