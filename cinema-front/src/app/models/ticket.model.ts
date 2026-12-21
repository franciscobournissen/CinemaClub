export interface TicketRequest {
  userId: number;
  functionId: number;
  rowNumber: number;
  colNumber: number;
}

// Occupied seat of a function (GET /api/functions/{id}/occupied-seats), 1-based.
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
  /** Purchase time (local ISO, no zone); secondary in the UI. */
  purchaseDate: string;
  functionId: number;
  /** Function start: "2026-12-21T23:00:00" (local time, no zone); the primary date in the UI. */
  functionStartTime: string;
  posterUrl: string | null;
}

// Response of GET /api/tickets/summary. Occupancy percentages range from 0 to 100.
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

// date: "2026-12-16" (local day, no time).
export interface DailySales {
  date: string;
  ticketsSold: number;
  revenue: number;
}

// startTime: "2026-12-17T20:00:00" (local time); occupancy from 0 to 100.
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

// Raw response of POST /api/tickets/buy (the full Ticket entity); only the fields in use are typed.
export interface PurchasedTicket {
  id: number;
  rowNumber: number;
  colNumber: number;
  purchaseDate: string;
}

// POST /api/tickets/buy-many: several seats of one function in a single all-or-nothing purchase.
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
