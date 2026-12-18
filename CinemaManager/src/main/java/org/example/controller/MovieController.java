package org.example.controller;

import org.example.model.Movie;
import org.example.service.MovieService;
import org.example.dto.MovieImpactDTO;
import org.example.security.AuthUser;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/movies")
public class MovieController {

    private final MovieService service;

    public MovieController(MovieService service) {
        this.service = service;
    }

    @GetMapping
    public List<Movie> getAllMovies() {
        return service.getAllMovies();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Movie> getMovieById(@PathVariable Long id) {
        Optional<Movie> movie = service.getMovieById(id);
        if (movie.isPresent()) {
            return ResponseEntity.ok(movie.get());
        } else {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping
    public ResponseEntity<?> createMovie(@RequestBody Movie newMovie) {
        return ResponseEntity.ok(service.createMovie(newMovie));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Movie> updateMovie(@PathVariable Long id, @RequestBody Movie movie,
                                             @AuthenticationPrincipal AuthUser authUser) {
        return service.updateMovie(id, movie, authUser == null ? null : authUser.id())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/impact")
    public ResponseEntity<MovieImpactDTO> getDeleteImpact(@PathVariable Long id) {
        return service.getDeleteImpact(id).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Movie> deleteMovie(@PathVariable Long id,
                                             @AuthenticationPrincipal AuthUser authUser) {
        Optional<Movie> deletedMovie = service.deleteMovie(id, authUser == null ? null : authUser.id());
        if (deletedMovie.isPresent()) {
            return ResponseEntity.ok(deletedMovie.get());
        } else {
            return ResponseEntity.notFound().build();
        }
    }
}
