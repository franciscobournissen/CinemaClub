export interface ApiError {
  error: string;
  status: number;
  timestamp: string;
}

/** Extracts a readable message from a JSON {error} body, a plain string body, or falls back. */
export function extractErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado. Intentá de nuevo.'): string {
  const body = (err as { error?: unknown } | null)?.error;
  if (typeof body === 'string' && body.trim()) return body.trim();
  const msg = (body as { error?: unknown } | null)?.error;
  if (typeof msg === 'string' && msg.trim()) return msg.trim();
  return fallback;
}
