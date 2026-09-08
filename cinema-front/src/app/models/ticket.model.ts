export interface TicketRequest {
  userId: number;
  functionId: number;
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

// Respuesta cruda de POST /api/tickets/buy (la entidad Ticket completa).
// Solo tipamos lo que efectivamente usamos.
export interface PurchasedTicket {
  id: number;
  rowNumber: number;
  colNumber: number;
  purchaseDate: string;
}
