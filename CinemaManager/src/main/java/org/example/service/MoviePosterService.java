package org.example.service;

import org.example.dto.PosterBackfillResultDTO;
import org.example.model.Movie;
import org.example.repository.MovieRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Poster lookups for movies. Deliberately not transactional: network calls must not hold a DB transaction,
 * and each repository save is its own short transaction.
 */
@Service
public class MoviePosterService {

    static final int BACKFILL_LIMIT = 200;
    static final String NOT_CONFIGURED = "El servicio de posters no está configurado: falta la clave de TMDB.";

    private static final Logger log = LoggerFactory.getLogger(MoviePosterService.class);

    private final MovieRepository repository;
    private final PosterFinder finder;

    public MoviePosterService(MovieRepository repository, PosterFinder finder) {
        this.repository = repository;
        this.finder = finder;
    }

    /**
     * Best-effort poster for a freshly created/edited movie; never throws.
     * previousTitle is null on create. A changed title (trim + case-insensitive) drops the old poster first.
     */
    public Movie assignPoster(Movie saved, String previousTitleOrNull) {
        if (saved == null || !finder.isConfigured()) {
            return saved;
        }
        try {
            Movie current = saved;
            if (previousTitleOrNull != null && current.getPosterUrl() != null
                    && !normalize(previousTitleOrNull).equals(normalize(current.getTitle()))) {
                current.setPosterUrl(null);
                current = repository.save(current);
            }
            if (current.getPosterUrl() == null) {
                Optional<String> url = finder.findPosterUrl(current.getTitle());
                if (url.isPresent()) {
                    current.setPosterUrl(url.get());
                    current = repository.save(current);
                }
            }
            return current;
        } catch (RuntimeException e) {
            log.warn("No se pudo asignar el poster de la película {} ({}).", saved.getId(), e.getClass().getSimpleName());
            return saved;
        }
    }

    /** Forces a new lookup; an existing poster is replaced only when a new one is found. Empty if unknown id. */
    public Optional<Movie> refresh(Long id) {
        requireConfigured();
        Optional<Movie> found = repository.findById(id);
        if (found.isEmpty()) {
            return found;
        }
        Movie movie = found.get();
        return Optional.of(lookupAndStore(movie).orElse(movie));
    }

    /** Looks up posters for up to {@value #BACKFILL_LIMIT} movies that have none, sequentially. */
    public PosterBackfillResultDTO backfill() {
        requireConfigured();
        List<Movie> pending = repository.findAll().stream()
                .filter(m -> m.getPosterUrl() == null)
                .limit(BACKFILL_LIMIT)
                .toList();
        int found = 0;
        for (Movie m : pending) {
            if (lookupAndStore(m).isPresent()) {
                found++;
            }
        }
        return new PosterBackfillResultDTO(pending.size(), found, pending.size() - found);
    }

    /** @return the saved movie when a poster was found and stored; empty otherwise (failures swallowed). */
    private Optional<Movie> lookupAndStore(Movie movie) {
        try {
            Optional<String> url = finder.findPosterUrl(movie.getTitle());
            if (url.isEmpty()) {
                return Optional.empty();
            }
            // Re-read right before writing to narrow the window for overwriting a concurrent edit.
            Movie fresh = repository.findById(movie.getId()).orElse(null);
            if (fresh == null) {
                return Optional.empty();
            }
            fresh.setPosterUrl(url.get());
            Movie saved = repository.save(fresh);
            movie.setPosterUrl(saved.getPosterUrl());
            return Optional.of(saved);
        } catch (RuntimeException e) {
            log.warn("No se pudo buscar el poster de la película {} ({}).", movie.getId(), e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private void requireConfigured() {
        if (!finder.isConfigured()) {
            throw new IllegalStateException(NOT_CONFIGURED);
        }
    }

    private static String normalize(String title) {
        return title == null ? "" : title.trim().toLowerCase(Locale.ROOT);
    }
}
