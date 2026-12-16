export interface CinemaRoom {
    id: number;
    name: string;
    totalRows: number;
    totalCols: number;
}

export interface NewRoom {
    name: string;
    totalRows: number;
    totalCols: number;
}

export const MAX_ROWS = 30;
export const MAX_COLS = 40;
export const MAX_NAME = 50;
