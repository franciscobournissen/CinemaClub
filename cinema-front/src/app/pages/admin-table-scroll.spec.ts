import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AdminPeliculasComponent } from './admin-peliculas/admin-peliculas';
import { AdminFuncionesComponent } from './admin-funciones/admin-funciones';
import { AdminSalasComponent } from './admin-salas/admin-salas';
import { UsuariosComponent } from './usuarios/usuarios';
import { MovieService } from '../services/movie.service';
import { FunctionService } from '../services/function.service';
import { RoomService } from '../services/room.service';
import { UserService } from '../services/user.service';
import { AuthService } from '../services/auth.service';

// Each admin table must live inside the shared .table-scroll wrapper so it scrolls
// horizontally on narrow windows instead of overflowing the page.
describe('Admin tables are wrapped in .table-scroll', () => {
  function render(component: new () => unknown): HTMLElement {
    const fixture = TestBed.createComponent(component as never);
    fixture.detectChanges();
    return (fixture as { nativeElement: HTMLElement }).nativeElement;
  }

  function expectWrapped(el: HTMLElement, tableClass: string) {
    const table = el.querySelector(`table.${tableClass}`);
    expect(table).not.toBeNull();
    const wrapper = table!.parentElement!;
    expect(wrapper.classList.contains('table-scroll')).toBe(true);
    expect(wrapper.children).toHaveLength(1);
  }

  it('admin-peliculas', () => {
    TestBed.configureTestingModule({ providers: [{ provide: MovieService, useValue: { getMovies: () => of([]) } }] });
    expectWrapped(render(AdminPeliculasComponent), 'movies-table');
  });

  it('admin-funciones', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: FunctionService, useValue: { getAllFunctions: () => of([]) } },
        { provide: MovieService, useValue: { getMovies: () => of([]) } },
        { provide: RoomService, useValue: { getRooms: () => of([]) } }
      ]
    });
    expectWrapped(render(AdminFuncionesComponent), 'functions-table');
  });

  it('admin-salas', () => {
    TestBed.configureTestingModule({ providers: [{ provide: RoomService, useValue: { getRooms: () => of([]) } }] });
    expectWrapped(render(AdminSalasComponent), 'rooms-table');
  });

  it('usuarios', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { getUsers: () => of([]) } },
        { provide: AuthService, useValue: { user: () => ({ userId: 1 }), logout: vi.fn() } }
      ]
    });
    expectWrapped(render(UsuariosComponent), 'users-table');
  });
});
