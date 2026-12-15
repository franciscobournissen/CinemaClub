export interface NewFunction {
  startTime: string;
  price: number;
}

export interface FunctionCheckRequest extends NewFunction {
  movieId: number;
  roomId: number;
}

export interface FunctionCheckResponse {
  endTime: string;
  errors: string[];
}
