import { Movie } from './movie.model';
import { CinemaRoom } from './cinema-room.model';

export interface CinemaFunction {
    id: number;
    movie: Movie;
    room: CinemaRoom;
    startTime: string;
    price: number;
}

/** Impacto de eliminar una función. */
export interface FunctionImpact {
  ticketsSold: number;
  started: boolean;
}
