export const CLASSIFICATIONS = ['ATP', '+13', '+16', '+18'] as const;

export interface Movie {
    id: number;
    title: string;
    description?: string;
    lengthMin: number;
    genres: string[];
    classification: string;
    /** https URL of the poster (image.tmdb.org) or null when none was found. */
    posterUrl?: string | null;
}

export interface NewMovie {
    title: string;
    description?: string;
    lengthMin: number;
    genres: string[];
    classification?: string;
}

/** Impacto de eliminar una película (funciones y entradas que se borran en cascada). */
export interface MovieImpact {
  functions: number;
  upcomingFunctions: number;
  ticketsSold: number;
  upcomingTicketsSold: number;
}

/** Result of the bulk poster completion. */
export interface PosterBackfillResult {
  processed: number;
  found: number;
  notFound: number;
}
