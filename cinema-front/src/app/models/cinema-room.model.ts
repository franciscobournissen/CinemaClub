export interface SeatPosition {
    rowNumber: number;
    colNumber: number;
}

export interface CinemaRoom {
    id: number;
    name: string;
    totalRows: number;
    totalCols: number;
    disabledSeats: SeatPosition[];
}

export interface NewRoom {
    name: string;
    totalRows: number;
    totalCols: number;
    disabledSeats?: SeatPosition[];
}

/** Impact of deleting a room: functions and tickets removed in cascade. */
export interface RoomImpact {
    functions: number;
    upcomingFunctions: number;
    ticketsSold: number;
    upcomingTicketsSold: number;
}

export const MAX_ROWS = 30;
export const MAX_COLS = 40;
export const MAX_NAME = 50;
