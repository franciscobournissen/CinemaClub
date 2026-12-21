import { CinemaRoom } from '../models/cinema-room.model';

type RoomDims = Pick<CinemaRoom, 'totalRows' | 'totalCols'> & Partial<Pick<CinemaRoom, 'disabledSeats'>>;

/** Usable seats: rows x columns minus the disabled ones. */
export function roomCapacity(room: RoomDims): number {
  return room.totalRows * room.totalCols - (room.disabledSeats?.length ?? 0);
}

/** True when the (1-based) seat is out of service. */
export function isSeatDisabled(room: Pick<CinemaRoom, 'disabledSeats'>, row: number, col: number): boolean {
  return (room.disabledSeats ?? []).some(s => s.rowNumber === row && s.colNumber === col);
}
