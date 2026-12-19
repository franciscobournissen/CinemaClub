package org.example.service;

import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.MovieRepository;
import org.example.dto.MovieImpactDTO;
import org.example.dto.TotalAndUpcoming;
import org.example.repository.TicketRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class MovieService {

    private final MovieRepository repository;

    private static final Logger log = LoggerFactory.getLogger(MovieService.class);

    private final CinemaFunctionRepository functionRepository;
    private final TicketRepository ticketRepository;
    private final Clock clock;
    private final CinemaFunctionService functionService;

    public MovieService(MovieRepository repository, CinemaFunctionRepository functionRepository,
                        TicketRepository ticketRepository, Clock clock,
                        CinemaFunctionService functionService) {
        this.functionService = functionService;
        this.repository = repository;
        this.functionRepository = functionRepository;
        this.ticketRepository = ticketRepository;
        this.clock = clock;
    }

    public List<Movie> getAllMovies() {
        return repository.findAll();
    }

    public Optional<Movie> getMovieById(Long id) {
        return repository.findById(id);
    }

    private static final List<String> CLASSIFICATIONS = List.of("ATP", "+13", "+16", "+18");

    /** Normalized values shared by create and update. */
    private record ValidatedMovie(String title, List<String> genres, String classification) {}

    public Movie createMovie(Movie movie) {
        ValidatedMovie v = validateAndNormalize(movie);
        movie.setTitle(v.title());
        movie.setGenres(v.genres());
        movie.setClassification(v.classification());
        return repository.save(movie);
    }

    /**
     * Replaces title, description, length, genres and classification (same id) with the same rules as create.
     * A longer duration is first checked against room overlaps of the upcoming functions (409 on conflict).
     * Nothing is touched or saved when validation fails. Empty when the movie does not exist.
     */
    @Transactional
    public Optional<Movie> updateMovie(Long id, Movie input, Long actorId) {
        Optional<Movie> found = repository.findById(id);
        if (found.isEmpty()) {
            return found;
        }
        Movie movie = found.get();
        ValidatedMovie v = validateAndNormalize(input);
        String oldTitle = movie.getTitle();
        int oldLength = movie.getLengthMin();
        if (input.getLengthMin() > oldLength) {
            functionService.assertMovieCanBeLengthened(id, input.getLengthMin());
        }
        movie.setTitle(v.title());
        movie.setDescription(input.getDescription());
        movie.setLengthMin(input.getLengthMin());
        movie.setGenres(new ArrayList<>(v.genres()));
        movie.setClassification(v.classification());
        Movie saved = repository.save(movie);
        AuditLog.info(log, "Admin {} editó la película {}: «{}» -> «{}», {} -> {} min",
                actorId, id, oldTitle, saved.getTitle(), oldLength, saved.getLengthMin());
        return Optional.of(saved);
    }

    private static ValidatedMovie validateAndNormalize(Movie movie) {
        if (movie == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }

        if (movie.getTitle() == null || movie.getTitle().isBlank()) {
            throw new IllegalArgumentException("El título es obligatorio.");
        }
        String title = movie.getTitle().trim();
        if (title.length() > 100) {
            throw new IllegalArgumentException("El título no puede superar los 100 caracteres.");
        }
        List<String> genres = normalizeGenres(movie);

        if (movie.getLengthMin() < 10) {
            throw new IllegalArgumentException("Una película no puede durar menos de 10 minutos.");
        }

        String classification = movie.getClassification() == null ? "" : movie.getClassification().trim();
        if (!classification.isEmpty() && !CLASSIFICATIONS.contains(classification)) {
            throw new IllegalArgumentException("Clasificación inválida. Valores permitidos: ATP, +13, +16, +18.");
        }

        if (genres.stream().anyMatch("Terror"::equalsIgnoreCase)) {
            classification = "+18";
        } else if (classification.isEmpty()) {
            classification = "ATP";
        }
        return new ValidatedMovie(title, genres, classification);
    }

    private static List<String> normalizeGenres(Movie movie) {
        List<String> raw;
        if (movie.hasGenresList()) {
            raw = movie.getGenres();
        } else if (movie.legacyGenreInput() != null) {
            raw = List.of(movie.legacyGenreInput());
        } else {
            raw = List.of();
        }
        Map<String, String> unique = new LinkedHashMap<>();
        for (String g : raw) {
            if (g == null || g.isBlank()) continue;
            String t = g.trim();
            if (t.length() > 50) {
                throw new IllegalArgumentException("Cada género puede tener hasta 50 caracteres.");
            }
            unique.putIfAbsent(t.toLowerCase(Locale.ROOT), t);
        }
        if (unique.isEmpty()) {
            throw new IllegalArgumentException("Elegí al menos un género.");
        }
        if (unique.size() > 5) {
            throw new IllegalArgumentException("Una película puede tener hasta 5 géneros.");
        }
        return new ArrayList<>(unique.values());
    }

    /** Read-only dry run for the delete warning; empty when the movie does not exist. */
    @Transactional(readOnly = true)
    public Optional<MovieImpactDTO> getDeleteImpact(Long id) {
        if (repository.findById(id).isEmpty()) {
            return Optional.empty();
        }
        LocalDateTime now = LocalDateTime.now(clock);
        TotalAndUpcoming functions = functionRepository.countFunctionsByMovieId(id, now);
        TotalAndUpcoming tickets = ticketRepository.countTicketsByMovieId(id, now);
        return Optional.of(new MovieImpactDTO(functions.total(), functions.upcoming(),
                tickets.total(), tickets.upcoming()));
    }

    /**
     * Always allowed: in ONE transaction hard-deletes the tickets of every function of the movie,
     * then those functions, then the movie (any failure rolls everything back).
     * Empty when the movie does not exist.
     */
    @Transactional
    public Optional<Movie> deleteMovie(Long id, Long actorId) {
        Optional<Movie> movieToDelete = repository.findById(id);
        if (movieToDelete.isPresent()) {
            int tickets = ticketRepository.deleteByMovieId(id);
            int functions = functionRepository.deleteByMovieId(id);
            repository.deleteById(id);
            AuditLog.info(log, "Admin {} eliminó la película {} («{}»): se eliminaron {} funciones y {} entradas vendidas",
                    actorId, id, movieToDelete.get().getTitle(), functions, tickets);
        }
        return movieToDelete;
    }
}
