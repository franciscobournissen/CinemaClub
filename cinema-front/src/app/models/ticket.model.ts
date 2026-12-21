export interface TicketRequest {
  userId: number;
  functionId: number;
  rowNumber: number;
  colNumber: number;
}

// Asiento ocupado de una función (GET /api/functions/{id}/occupied-seats), 1-based.
export interface OccupiedSeat {
  rowNumber: number;
  colNumber: number;
}

export interface TicketResponse {
  ticketId: number;
  movieTitle: string;
  roomName: string;
  rowNumber: number;
  colNumber: number;
  /** Cuándo se compró el ticket (ISO local sin zona). Es secundario en la UI. */
  purchaseDate: string;
  /** Función a la que pertenece el ticket. */
  functionId: number;
  /** Cuándo es la función: "2026-12-21T23:00:00" (hora local, sin zona). Es la fecha principal. */
  functionStartTime: string;
  posterUrl: string | null;
}

// Respuesta de GET /api/tickets/summary. Los porcentajes de ocupación van de 0 a 100.
export interface RoomOccupancy {
  roomId: number;
  roomName: string;
  capacity: number;
  functions: number;
  ticketsSold: number;
  occupancy: number;
}

export interface MovieSales {
  movieId: number;
  title: string;
  ticketsSold: number;
  revenue: number;
}

// date: "2026-12-16" (día local, sin hora).
export interface DailySales {
  date: string;
  ticketsSold: number;
  revenue: number;
}

// startTime: "2026-12-17T20:00:00" (hora local); occupancy de 0 a 100.
export interface FunctionOccupancy {
  functionId: number;
  movieTitle: string;
  roomName: string;
  startTime: string;
  capacity: number;
  ticketsSold: number;
  occupancy: number;
}

export interface SalesSummary {
  ticketsSold: number;
  totalRevenue: number;
  averageOccupancy: number;
  rooms: RoomOccupancy[];
  topMovies: MovieSales[];
  dailySales: DailySales[];
  upcomingFunctions: FunctionOccupancy[];
}

// Respuesta cruda de POST /api/tickets/buy (la entidad Ticket completa).
// Solo tipamos lo que efectivamente usamos.
export interface PurchasedTicket {
  id: number;
  rowNumber: number;
  colNumber: number;
  purchaseDate: string;
}

// POST /api/tickets/buy-many: varios asientos de una misma función en una sola compra (todo o nada).
export interface BuyManyRequest {
  userId: number;
  functionId: number;
  seats: OccupiedSeat[];
}

export interface BoughtTicket {
  ticketId: number;
  rowNumber: number;
  colNumber: number;
  pricePaid: number;
}

export interface BuyManyResponse {
  tickets: BoughtTicket[];
  totalPaid: number;
}
