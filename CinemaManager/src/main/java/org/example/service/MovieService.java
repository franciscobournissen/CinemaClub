package org.example.service;

import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.MovieRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
public class MovieService {

    private final MovieRepository repository;

    private final CinemaFunctionRepository functionRepository;

    public MovieService(MovieRepository repository, CinemaFunctionRepository functionRepository) {
        this.repository = repository;
        this.functionRepository = functionRepository;
    }

    public List<Movie> getAllMovies() {
        return repository.findAll();
    }

    public Optional<Movie> getMovieById(Long id) {
        return repository.findById(id);
    }

    private static final List<String> CLASSIFICATIONS = List.of("ATP", "+13", "+16", "+18");

    public Movie createMovie(Movie movie) {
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
        if (movie.getGenre() == null || movie.getGenre().isBlank()) {
            throw new IllegalArgumentException("El género es obligatorio.");
        }
        String genre = movie.getGenre().trim();

        if (movie.getLengthMin() < 10) {
            throw new IllegalArgumentException("Una película no puede durar menos de 10 minutos.");
        }

        String classification = movie.getClassification() == null ? "" : movie.getClassification().trim();
        if (!classification.isEmpty() && !CLASSIFICATIONS.contains(classification)) {
            throw new IllegalArgumentException("Clasificación inválida. Valores permitidos: ATP, +13, +16, +18.");
        }

        movie.setTitle(title);
        movie.setGenre(genre);
        if ("Terror".equalsIgnoreCase(genre)) {
            movie.setClassification("+18");
        } else {
            movie.setClassification(classification.isEmpty() ? "ATP" : classification);
        }

        return repository.save(movie);
    }

    public Optional<Movie> deleteMovie(Long id) {
        Optional<Movie> movieToDelete = repository.findById(id);
        if (movieToDelete.isPresent()) {
            long functions = functionRepository.countByMovieId(id);
            if (functions > 0) {
                throw new IllegalStateException("No se puede eliminar «" + movieToDelete.get().getTitle()
                        + "»: tiene " + functions + (functions == 1 ? " función programada" : " funciones programadas")
                        + ". Eliminá o reprogramá sus funciones primero.");
            }
            repository.deleteById(id);
        }
        return movieToDelete;
    }
}
