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
  purchaseDate: string;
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

export interface SalesSummary {
  ticketsSold: number;
  totalRevenue: number;
  averageOccupancy: number;
  rooms: RoomOccupancy[];
}

// Respuesta cruda de POST /api/tickets/buy (la entidad Ticket completa).
// Solo tipamos lo que efectivamente usamos.
export interface PurchasedTicket {
  id: number;
  rowNumber: number;
  colNumber: number;
  purchaseDate: string;
}
