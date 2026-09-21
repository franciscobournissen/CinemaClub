import { Routes } from '@angular/router';
import { DashboardComponent } from './pages/dashboard/dashboard';
import { CarteleraComponent } from './pages/cartelera/cartelera';
import { TicketsComponent } from './pages/tickets/tickets';
import { UsuariosComponent } from './pages/usuarios/usuarios';

export const routes: Routes = [
  { path: '', component: DashboardComponent },
  { path: 'peliculas', component: CarteleraComponent },
  { path: 'tickets', component: TicketsComponent },
  { path: 'usuarios', component: UsuariosComponent },
  { path: '**', redirectTo: '' }
];
