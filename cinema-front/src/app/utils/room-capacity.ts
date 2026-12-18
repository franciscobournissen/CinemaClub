import { CinemaRoom } from '../models/cinema-room.model';

type RoomDims = Pick<CinemaRoom, 'totalRows' | 'totalCols'> & Partial<Pick<CinemaRoom, 'disabledSeats'>>;

/** Butacas utilizables: filas x columnas menos las inhabilitadas. */
export function roomCapacity(room: RoomDims): number {
  return room.totalRows * room.totalCols - (room.disabledSeats?.length ?? 0);
}

/** true si la butaca (1-based) está fuera de servicio. */
export function isSeatDisabled(room: Pick<CinemaRoom, 'disabledSeats'>, row: number, col: number): boolean {
  return (room.disabledSeats ?? []).some(s => s.rowNumber === row && s.colNumber === col);
}
