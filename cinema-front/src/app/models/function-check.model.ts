export interface NewFunction {
  startTime: string;
  price: number;
}

export interface FunctionCheckRequest extends NewFunction {
  movieId: number;
  roomId: number;
  /** Presente solo al editar una función existente. */
  functionId?: number;
}

export interface FunctionUpdateRequest extends NewFunction {
  movieId: number;
  roomId: number;
}

export interface FunctionCheckResponse {
  endTime: string;
  errors: string[];
  /** Entradas vendidas de la función (0 al crear). Puede faltar: se toma como 0. */
  ticketsSold?: number;
}
