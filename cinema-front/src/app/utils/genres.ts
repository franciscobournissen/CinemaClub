export const MAX_GENRES = 5;
export const MAX_GENRE_LENGTH = 50;

export const SUGGESTED_GENRES = [
  'Acción', 'Aventura', 'Animación', 'Ciencia ficción', 'Comedia', 'Documental',
  'Drama', 'Fantasía', 'Musical', 'Romance', 'Suspenso', 'Terror'
];

/** "Acción · Ciencia ficción"; empty when there are no genres. */
export function formatGenres(movie: { genres?: string[] | null } | null | undefined): string {
  return (movie?.genres ?? []).join(' · ');
}
