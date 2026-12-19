package org.example.dto;

/** Result of a poster backfill run: movies tried, posters found and not found. */
public record PosterBackfillResultDTO(int processed, int found, int notFound) {
}
