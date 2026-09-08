package org.example.service;

import org.example.model.Movie;
import org.example.repository.MovieRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
public class MovieService {

    private final MovieRepository repository;

    public MovieService(MovieRepository repository) {
        this.repository = repository;
    }

    public List<Movie> getAllMovies() {
        return repository.findAll();
    }

    public Optional<Movie> getMovieById(Long id) {
        return repository.findById(id);
    }

    public Movie createMovie(Movie movie) {

        if (movie.getLengthMin() < 10) {
            throw new IllegalArgumentException("Una película no puede durar menos de 10 minutos.");
        }

        if ("Terror".equalsIgnoreCase(movie.getGenre())) {
            movie.setClassification("+18");
        }

        return repository.save(movie);
    }

    public Optional<Movie> deleteMovie(Long id) {
        Optional<Movie> movieToDelete = repository.findById(id);
        if (movieToDelete.isPresent()) {
            repository.deleteById(id);
        }
        return movieToDelete;
    }
}