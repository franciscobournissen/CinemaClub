import { Routes } from '@angular/router';
import { CarteleraComponent } from './pages/cartelera/cartelera';
import { TicketsComponent } from './pages/tickets/tickets';
import { UsuariosComponent } from './pages/usuarios/usuarios';

export const routes: Routes = [
  { path: '', component: CarteleraComponent },
  { path: 'tickets', component: TicketsComponent },
  { path: 'usuarios', component: UsuariosComponent },
  { path: '**', redirectTo: '' }
];
