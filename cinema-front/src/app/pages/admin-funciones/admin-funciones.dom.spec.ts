import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AdminFuncionesComponent } from './admin-funciones';
import { FunctionService } from '../../services/function.service';
import { MovieService } from '../../services/movie.service';
import { RoomService } from '../../services/room.service';

const dune = { id: 1, title: 'Dune', lengthMin: 155, genre: 'Ciencia ficción', classification: 'ATP' };
const roomA = { id: 5, name: 'Sala A - IMAX', totalRows: 10, totalCols: 12 };

function setup(errors: string[]) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: FunctionService,
        useValue: {
          getAllFunctions: () => of([]),
          checkFunction: () => of({ endTime: '2099-12-20T22:35:00', errors }),
          createFunction: vi.fn()
        }
      },
      { provide: MovieService, useValue: { getMovies: () => of([dune]) } },
      { provide: RoomService, useValue: { getRooms: () => of([roomA]) } }
    ]
  });
  const fixture = TestBed.createComponent(AdminFuncionesComponent);
  fixture.detectChanges();
  const cmp = fixture.componentInstance;
  cmp.openForm();
  cmp.onMovie('1'); cmp.onRoom('5'); cmp.onStart('2099-12-20T20:00'); cmp.onPrice('4200');
  cmp.review();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, publish: () => el.querySelector<HTMLButtonElement>('.btn-publish')! };
}

describe('AdminFunciones review step DOM', () => {
  it('renders the summary', () => {
    const { el } = setup([]);
    const text = el.querySelector('.summary')!.textContent!;
    expect(text).toContain('Dune (155 min)');
    expect(text).toContain('Sala A - IMAX');
    expect(text).toContain('120 butacas');
    expect(text).toContain('$4.200');
  });

  it('keeps "Confirmar y publicar" disabled when the check returns errors', () => {
    const { el, publish } = setup(['La sala está ocupada en ese horario.']);
    expect(el.querySelector('.check-errors')!.textContent).toContain('La sala está ocupada en ese horario.');
    expect(el.querySelector('input[type=checkbox]')).toBeNull();
    expect(publish().textContent).toContain('Confirmar y publicar');
    expect(publish().disabled).toBe(true);
  });

  it('enables publish only after the checkbox when there are no errors', () => {
    const { fixture, el, publish } = setup([]);
    expect(publish().disabled).toBe(true);
    const box = el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(publish().disabled).toBe(false);
  });
});
