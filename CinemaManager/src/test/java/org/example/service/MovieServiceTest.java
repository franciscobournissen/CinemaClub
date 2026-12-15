package org.example.service;

import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.MovieRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MovieServiceTest {

    @Mock MovieRepository repository;
    @Mock CinemaFunctionRepository functionRepository;
    @InjectMocks MovieService service;

    @BeforeEach
    void echoSave() {
        lenient().when(repository.save(any(Movie.class))).thenAnswer(i -> i.getArgument(0));
    }

    private Movie movie(String title, int len, String genre, String cls) {
        return new Movie(title, len, genre, cls);
    }

    private String badRequest(Movie m) {
        String msg = assertThrows(IllegalArgumentException.class, () -> service.createMovie(m)).getMessage();
        verify(repository, never()).save(any());
        return msg;
    }

    // ---- delete ----

    @Test
    void deleteWithOneFunctionIsRejectedSingular() {
        when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
        when(functionRepository.countByMovieId(1L)).thenReturn(1L);
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> service.deleteMovie(1L));
        assertEquals("No se puede eliminar «Dune»: tiene 1 función programada. "
                + "Eliminá o reprogramá sus funciones primero.", e.getMessage());
        verify(repository, never()).deleteById(any());
    }

    @Test
    void deleteWithSeveralFunctionsIsRejectedPlural() {
        when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
        when(functionRepository.countByMovieId(1L)).thenReturn(3L);
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> service.deleteMovie(1L));
        assertEquals("No se puede eliminar «Dune»: tiene 3 funciones programadas. "
                + "Eliminá o reprogramá sus funciones primero.", e.getMessage());
        verify(repository, never()).deleteById(any());
    }

    @Test
    void deleteWithoutFunctionsDeletes() {
        Movie m = movie("Dune", 166, "SciFi", "+13");
        when(repository.findById(1L)).thenReturn(Optional.of(m));
        when(functionRepository.countByMovieId(1L)).thenReturn(0L);
        assertSame(m, service.deleteMovie(1L).orElseThrow());
        verify(repository).deleteById(1L);
    }

    @Test
    void deleteUnknownReturnsEmptyAndDoesNotDelete() {
        when(repository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.deleteMovie(9L).isEmpty());
        verify(repository, never()).deleteById(any());
    }

    // ---- create ----

    @Test
    void shortMovieRejected() {
        assertEquals("Una película no puede durar menos de 10 minutos.",
                badRequest(movie("X", 9, "Drama", "ATP")));
    }

    @Test
    void titleRequired() {
        assertEquals("El título es obligatorio.", badRequest(movie(null, 100, "Drama", "ATP")));
        assertEquals("El título es obligatorio.", badRequest(movie("   ", 100, "Drama", "ATP")));
    }

    @Test
    void titleMax100() {
        assertEquals("El título no puede superar los 100 caracteres.",
                badRequest(movie("a".repeat(101), 100, "Drama", "ATP")));
        assertEquals(100, service.createMovie(movie("a".repeat(100), 100, "Drama", "ATP")).getTitle().length());
    }

    @Test
    void genreRequired() {
        assertEquals("El género es obligatorio.", badRequest(movie("X", 100, null, "ATP")));
        assertEquals("El género es obligatorio.", badRequest(movie("X", 100, "  ", "ATP")));
    }

    @Test
    void invalidClassificationRejected() {
        assertEquals("Clasificación inválida. Valores permitidos: ATP, +13, +16, +18.",
                badRequest(movie("X", 100, "Drama", "PG")));
    }

    @Test
    void validClassificationKeptAndTextTrimmed() {
        Movie saved = service.createMovie(movie("  Dune ", 100, " SciFi ", "+16"));
        assertEquals("Dune", saved.getTitle());
        assertEquals("SciFi", saved.getGenre());
        assertEquals("+16", saved.getClassification());
    }

    @Test
    void missingClassificationDefaultsToAtp() {
        assertEquals("ATP", service.createMovie(movie("X", 100, "Drama", null)).getClassification());
        assertEquals("ATP", service.createMovie(movie("X", 100, "Drama", " ")).getClassification());
    }

    @Test
    void terrorForcesPlus18EvenIfAtpSentOrMissing() {
        assertEquals("+18", service.createMovie(movie("X", 100, "terror", "ATP")).getClassification());
        assertEquals("+18", service.createMovie(movie("X", 100, "Terror", null)).getClassification());
    }
}
