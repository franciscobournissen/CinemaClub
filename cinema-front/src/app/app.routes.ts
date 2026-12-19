import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './guards/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then(m => m.LoginComponent)
  },
  {
    path: 'registro',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/registro/registro').then(m => m.RegistroComponent)
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./layouts/admin-layout/admin-layout').then(m => m.AdminLayoutComponent),
    children: [
      { path: '', loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.DashboardComponent) },
      { path: 'usuarios', loadComponent: () => import('./pages/usuarios/usuarios').then(m => m.UsuariosComponent) },
      { path: 'peliculas', loadComponent: () => import('./pages/admin-peliculas/admin-peliculas').then(m => m.AdminPeliculasComponent) },
      { path: 'funciones', loadComponent: () => import('./pages/admin-funciones/admin-funciones').then(m => m.AdminFuncionesComponent) },
      { path: 'salas', loadComponent: () => import('./pages/admin-salas/admin-salas').then(m => m.AdminSalasComponent) }
    ]
  },
  {
    path: '',
    loadComponent: () => import('./layouts/client-layout/client-layout').then(m => m.ClientLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/cartelera/cartelera').then(m => m.CarteleraComponent) },
      { path: 'peliculas/:id', loadComponent: () => import('./pages/pelicula/pelicula').then(m => m.PeliculaComponent) },
      { path: 'creditos', loadComponent: () => import('./pages/creditos/creditos').then(m => m.CreditosComponent) },
      {
        path: 'tickets',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/tickets/tickets').then(m => m.TicketsComponent)
      },
      {
        path: 'cuenta',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/cuenta/cuenta').then(m => m.CuentaComponent)
      },
      {
        path: 'mis-tickets',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/mis-tickets/mis-tickets').then(m => m.MisTicketsComponent)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
