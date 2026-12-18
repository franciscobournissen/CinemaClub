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

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Arrays;
import java.util.List;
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
        assertEquals("Elegí al menos un género.", badRequest(movie("X", 100, null, "ATP")));
        assertEquals("Elegí al menos un género.", badRequest(movie("X", 100, "  ", "ATP")));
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
        assertEquals(List.of("SciFi"), saved.getGenres());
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

    // ---- multiple genres ----

    private String rejected(Movie m) {
        return assertThrows(IllegalArgumentException.class, () -> service.createMovie(m)).getMessage();
    }

    private Movie withGenres(String cls, String... genres) {
        Movie m = new Movie("X", 100, "unused", cls);
        m.setGenres(new java.util.ArrayList<>(Arrays.asList(genres)));
        return m;
    }

    @Test
    void genresTrimmedBlankRemovedAndDedupedCaseInsensitiveKeepingFirstSpelling() {
        Movie saved = service.createMovie(withGenres("ATP", " Acción ", "", "  ", "ciencia ficción", "ACCIÓN", "Ciencia ficción", null));
        assertEquals(List.of("Acción", "ciencia ficción"), saved.getGenres());
        verify(repository).save(saved);
    }

    @Test
    void emptyOrAllBlankGenresRejected() {
        assertEquals("Elegí al menos un género.", rejected(withGenres("ATP")));
        assertEquals("Elegí al menos un género.", rejected(withGenres("ATP", " ", "")));
    }

    @Test
    void fiveGenresOkSixRejectedAndDuplicatesDontCount() {
        assertEquals(5, service.createMovie(withGenres("ATP", "a", "b", "c", "d", "e")).getGenres().size());
        assertEquals("Una película puede tener hasta 5 géneros.",
                rejected(withGenres("ATP", "a", "b", "c", "d", "e", "f")));
        assertEquals(5, service.createMovie(withGenres("ATP", "a", "b", "c", "d", "e", "E", "A")).getGenres().size());
    }

    @Test
    void genreLengthBoundary() {
        assertEquals(50, service.createMovie(withGenres("ATP", "g".repeat(50))).getGenres().get(0).length());
        assertEquals("Cada género puede tener hasta 50 caracteres.", rejected(withGenres("ATP", "ok", "g".repeat(51))));
        assertEquals(50, service.createMovie(withGenres("ATP", " " + "g".repeat(50) + " ")).getGenres().get(0).length());
    }

    @Test
    void terrorInAnyPositionForcesPlus18CaseInsensitive() {
        assertEquals("+18", service.createMovie(withGenres("ATP", "Acción", "TERROR")).getClassification());
        assertEquals("+18", service.createMovie(withGenres(null, "terror", "Drama")).getClassification());
        assertEquals("+18", service.createMovie(withGenres("+13", "Drama", " Terror ", "x")).getClassification());
    }

    @Test
    void nonTerrorKeepsRequestedOrDefaultClassification() {
        assertEquals("+16", service.createMovie(withGenres("+16", "Acción", "Terrorífico")).getClassification());
        assertEquals("ATP", service.createMovie(withGenres(null, "Acción", "Drama")).getClassification());
    }

    @Test
    void legacyGenreStringUsedWhenGenresAbsentAndIgnoredWhenBothPresent() throws Exception {
        ObjectMapper om = new ObjectMapper();
        Movie legacy = om.readValue("{\"title\":\"X\",\"lengthMin\":100,\"genre\":\" Drama \"}", Movie.class);
        assertEquals(List.of("Drama"), service.createMovie(legacy).getGenres());

        Movie both = om.readValue("{\"title\":\"X\",\"lengthMin\":100,\"genre\":\"Drama\",\"genres\":[\"Acción\",\"Comedia\"]}", Movie.class);
        assertEquals(List.of("Acción", "Comedia"), service.createMovie(both).getGenres());

        Movie emptyListWins = om.readValue("{\"title\":\"X\",\"lengthMin\":100,\"genre\":\"Drama\",\"genres\":[]}", Movie.class);
        assertEquals("Elegí al menos un género.", rejected(emptyListWins));

        Movie nullGenresFallsBack = om.readValue("{\"title\":\"X\",\"lengthMin\":100,\"genre\":\"Drama\",\"genres\":null}", Movie.class);
        assertEquals(List.of("Drama"), service.createMovie(nullGenresFallsBack).getGenres());

        assertEquals("Elegí al menos un género.",
                rejected(om.readValue("{\"title\":\"X\",\"lengthMin\":100}", Movie.class)));
    }

    @Test
    void jsonShapeHasGenresArrayAndNoGenreProperty() throws Exception {
        Movie saved = service.createMovie(withGenres("ATP", "Acción", "Ciencia ficción"));
        var node = new ObjectMapper().readTree(new ObjectMapper().writeValueAsString(saved));
        assertTrue(node.get("genres").isArray());
        assertEquals("Acción", node.get("genres").get(0).asText());
        assertEquals("Ciencia ficción", node.get("genres").get(1).asText());
        assertFalse(node.has("genre"));
        assertFalse(node.has("legacyGenre"));
        assertFalse(node.has("legacyGenreInput"));
        assertTrue(new ObjectMapper().readTree(new ObjectMapper().writeValueAsString(new Movie())).get("genres").isArray());
    }

    @Test
    void legacyConstructorCreatesOneElementList() {
        assertEquals(List.of("Drama"), new Movie("T", 100, "Drama", "ATP").getGenres());
    }

}
