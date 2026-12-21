export interface NewFunction {
  startTime: string;
  price: number;
}

export interface FunctionCheckRequest extends NewFunction {
  movieId: number;
  roomId: number;
  /** Present only when editing an existing function. */
  functionId?: number;
}

export interface FunctionUpdateRequest extends NewFunction {
  movieId: number;
  roomId: number;
}

export interface FunctionCheckResponse {
  endTime: string;
  errors: string[];
  /** Tickets sold for the function (0 on create). May be missing: treated as 0. */
  ticketsSold?: number;
}
