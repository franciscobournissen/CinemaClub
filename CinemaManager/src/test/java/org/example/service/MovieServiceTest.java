package org.example.service;

import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.MovieRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MovieServiceTest {

    @Mock MovieRepository repository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock org.example.repository.TicketRepository ticketRepository;
    @Mock CinemaFunctionService functionService;
    final java.time.LocalDateTime now = java.time.LocalDateTime.of(2030, 5, 1, 20, 0);
    @Spy java.time.Clock clock = java.time.Clock.fixed(now.atZone(java.time.ZoneId.systemDefault()).toInstant(),
            java.time.ZoneId.systemDefault());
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

    private ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> captureLog() {
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(MovieService.class)).addAppender(appender);
        return appender;
    }

    @Test
    void deleteWithFunctionsAndTicketsCascadesInOrderAndReturnsMovie() {
        Movie m = movie("Dune", 166, "SciFi", "+13");
        when(repository.findById(1L)).thenReturn(Optional.of(m));
        when(ticketRepository.deleteByMovieId(1L)).thenReturn(12);
        when(functionRepository.deleteByMovieId(1L)).thenReturn(3);
        assertSame(m, service.deleteMovie(1L, 7L).orElseThrow());
        var order = inOrder(ticketRepository, functionRepository, repository);
        order.verify(ticketRepository).deleteByMovieId(1L);
        order.verify(functionRepository).deleteByMovieId(1L);
        order.verify(repository).deleteById(1L);
    }

    @Test
    void deleteWithoutFunctionsDeletes() {
        Movie m = movie("Dune", 166, "SciFi", "+13");
        when(repository.findById(1L)).thenReturn(Optional.of(m));
        assertSame(m, service.deleteMovie(1L, 7L).orElseThrow());
        verify(repository).deleteById(1L);
    }

    @Test
    void deleteUnknownReturnsEmptyAndDeletesNothing() {
        when(repository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.deleteMovie(9L, 7L).isEmpty());
        verify(repository, never()).deleteById(any());
        verify(ticketRepository, never()).deleteByMovieId(any());
        verify(functionRepository, never()).deleteByMovieId(any());
    }

    @Test
    void failureWhileDeletingFunctionsPropagatesAndMovieIsNotDeleted() {
        when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
        when(functionRepository.deleteByMovieId(1L)).thenThrow(new IllegalStateException("boom"));
        assertThrows(IllegalStateException.class, () -> service.deleteMovie(1L, 7L));
        verify(repository, never()).deleteById(any());
    }

    @Test
    void deleteMovieIsTransactionalSoAFailureRollsEverythingBack() throws Exception {
        // Atomicity comes from Spring's proxy honoring this annotation (checked live against PostgreSQL).
        assertNotNull(MovieService.class.getMethod("deleteMovie", Long.class, Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class));
        assertTrue(MovieService.class.getMethod("getDeleteImpact", Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class).readOnly());
    }

    @Test
    void deleteWritesAuditLineWithActorTitleAndCountsOnly() {
        var appender = captureLog();
        try {
            when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
            when(ticketRepository.deleteByMovieId(1L)).thenReturn(12);
            when(functionRepository.deleteByMovieId(1L)).thenReturn(3);
            service.deleteMovie(1L, 7L);
            assertEquals(1, appender.list.size());
            assertEquals(ch.qos.logback.classic.Level.INFO, appender.list.get(0).getLevel());
            assertEquals("Admin 7 eliminó la película 1 («Dune»): se eliminaron 3 funciones y 12 entradas vendidas",
                    appender.list.get(0).getFormattedMessage());
        } finally {
            ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(MovieService.class)).detachAppender(appender);
        }
    }

    // ---- delete impact ----

    @Test
    void impactUnknownIsEmpty() {
        when(repository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.getDeleteImpact(9L).isEmpty());
    }

    @Test
    void impactCombinesCountsAndUsesClockNowWithoutDeleting() {
        when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
        when(functionRepository.countFunctionsByMovieId(1L, now)).thenReturn(new org.example.dto.TotalAndUpcoming(4, 1));
        when(ticketRepository.countTicketsByMovieId(1L, now)).thenReturn(new org.example.dto.TotalAndUpcoming(9, 2));
        assertEquals(new org.example.dto.MovieImpactDTO(4, 1, 9, 2), service.getDeleteImpact(1L).orElseThrow());
        verify(repository, never()).deleteById(any());
        verify(ticketRepository, never()).deleteByMovieId(any());
        verify(functionRepository, never()).deleteByMovieId(any());
    }

    @Test
    void impactZeroCases() {
        when(repository.findById(1L)).thenReturn(Optional.of(movie("Dune", 166, "SciFi", "+13")));
        when(functionRepository.countFunctionsByMovieId(1L, now)).thenReturn(new org.example.dto.TotalAndUpcoming(0, 0));
        when(ticketRepository.countTicketsByMovieId(1L, now)).thenReturn(new org.example.dto.TotalAndUpcoming(0, 0));
        assertEquals(new org.example.dto.MovieImpactDTO(0, 0, 0, 0), service.getDeleteImpact(1L).orElseThrow());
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


    // ---- update ----

    private Movie stored() {
        Movie m = movie("Dune", 120, "SciFi", "+13");
        m.setId(1L);
        m.setDescription("old");
        m.setGenres(new java.util.ArrayList<>(List.of("SciFi", "Aventura", "Drama")));
        return m;
    }

    private Movie input(String title, int len, String cls, String... genres) {
        Movie m = new Movie(title, len, "unused", cls);
        m.setDescription("new desc");
        m.setGenres(new java.util.ArrayList<>(Arrays.asList(genres)));
        return m;
    }

    private String updateRejected(Movie in) {
        Movie s = stored();
        when(repository.findById(1L)).thenReturn(Optional.of(s));
        String msg = assertThrows(IllegalArgumentException.class, () -> service.updateMovie(1L, in, 7L)).getMessage();
        verify(repository, never()).save(any());
        verify(functionService, never()).assertMovieCanBeLengthened(any(), anyInt());
        assertEquals("Dune", s.getTitle());
        assertEquals(120, s.getLengthMin());
        assertEquals("old", s.getDescription());
        assertEquals("+13", s.getClassification());
        assertEquals(List.of("SciFi", "Aventura", "Drama"), s.getGenres());
        return msg;
    }

    @Test
    void updateReplacesFieldsKeepsIdAndReturnsSaved() {
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        Movie saved = service.updateMovie(1L, input("  Dune 2 ", 150, "+16", " Acción "), 7L).orElseThrow();
        assertEquals(1L, saved.getId());
        assertEquals("Dune 2", saved.getTitle());
        assertEquals("new desc", saved.getDescription());
        assertEquals(150, saved.getLengthMin());
        assertEquals("+16", saved.getClassification());
        assertEquals(List.of("Acción"), saved.getGenres());
        verify(repository).save(saved);
    }

    @Test
    void updateUnknownIdIsEmptyAndSavesNothing() {
        when(repository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.updateMovie(9L, input("X", 100, "ATP", "Drama"), 7L).isEmpty());
        verify(repository, never()).save(any());
        verifyNoInteractions(functionService);
    }

    @Test
    void updateValidationErrorsMatchCreateAndChangeNothing() {
        assertEquals("El cuerpo de la solicitud es obligatorio.", updateRejected(null));
        assertEquals("El título es obligatorio.", updateRejected(input(" ", 100, "ATP", "Drama")));
        assertEquals("El título no puede superar los 100 caracteres.", updateRejected(input("a".repeat(101), 100, "ATP", "Drama")));
        assertEquals("Elegí al menos un género.", updateRejected(input("X", 100, "ATP")));
        assertEquals("Una película puede tener hasta 5 géneros.", updateRejected(input("X", 100, "ATP", "a", "b", "c", "d", "e", "f")));
        assertEquals("Cada género puede tener hasta 50 caracteres.", updateRejected(input("X", 100, "ATP", "g".repeat(51))));
        assertEquals("Una película no puede durar menos de 10 minutos.", updateRejected(input("X", 9, "ATP", "Drama")));
        assertEquals("Clasificación inválida. Valores permitidos: ATP, +13, +16, +18.", updateRejected(input("X", 100, "PG", "Drama")));
    }

    @Test
    void updateTerrorForcesPlus18AndEmptyClassificationDefaultsToAtp() {
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        assertEquals("+18", service.updateMovie(1L, input("X", 100, "ATP", "Drama", "TERROR"), 7L).orElseThrow().getClassification());
        assertEquals("ATP", service.updateMovie(1L, input("X", 100, " ", "Drama"), 7L).orElseThrow().getClassification());
        assertEquals("ATP", service.updateMovie(1L, input("X", 100, null, "Drama"), 7L).orElseThrow().getClassification());
    }

    @Test
    void updateGenresReplacedFewerReorderedAndLegacy() throws Exception {
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        assertEquals(List.of("Drama"), service.updateMovie(1L, input("X", 100, "ATP", "Drama"), 7L).orElseThrow().getGenres());
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        assertEquals(List.of("Drama", "SciFi"), service.updateMovie(1L, input("X", 100, "ATP", "Drama", "SciFi"), 7L).orElseThrow().getGenres());
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        Movie legacy = new ObjectMapper().readValue("{\"title\":\"X\",\"lengthMin\":100,\"genre\":\" Comedia \"}", Movie.class);
        assertEquals(List.of("Comedia"), service.updateMovie(1L, legacy, 7L).orElseThrow().getGenres());
    }

    @Test
    void updateLongerRunsOverlapCheckBeforeSaving() {
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        service.updateMovie(1L, input("Dune", 121, "ATP", "Drama"), 7L);
        var order = inOrder(functionService, repository);
        order.verify(functionService).assertMovieCanBeLengthened(1L, 121);
        order.verify(repository).save(any(Movie.class));
    }

    @Test
    void updateConflictIsPropagatedAndNothingIsSaved() {
        Movie s = stored();
        when(repository.findById(1L)).thenReturn(Optional.of(s));
        doThrow(new IllegalStateException("choque")).when(functionService).assertMovieCanBeLengthened(1L, 200);
        assertEquals("choque", assertThrows(IllegalStateException.class,
                () -> service.updateMovie(1L, input("Otro", 200, "ATP", "Drama"), 7L)).getMessage());
        verify(repository, never()).save(any());
        assertEquals("Dune", s.getTitle());
        assertEquals(120, s.getLengthMin());
    }

    @Test
    void updateShorterOrEqualNeverChecksOverlap() {
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        service.updateMovie(1L, input("Dune", 119, "ATP", "Drama"), 7L);
        when(repository.findById(1L)).thenReturn(Optional.of(stored()));
        service.updateMovie(1L, input("Dune", 120, "ATP", "Drama"), 7L);
        verifyNoInteractions(functionService);
        verify(repository, times(2)).save(any(Movie.class));
    }

    @Test
    void updateIsTransactional() throws Exception {
        assertNotNull(MovieService.class.getMethod("updateMovie", Long.class, Movie.class, Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class));
    }

    @Test
    void updateWritesAuditLine() {
        var appender = captureLog();
        try {
            when(repository.findById(1L)).thenReturn(Optional.of(stored()));
            service.updateMovie(1L, input("Dune 2", 150, "ATP", "Drama"), 7L);
            assertEquals(1, appender.list.size());
            assertEquals(ch.qos.logback.classic.Level.INFO, appender.list.get(0).getLevel());
            assertEquals("Admin 7 editó la película 1: «Dune» -> «Dune 2», 120 -> 150 min",
                    appender.list.get(0).getFormattedMessage());
        } finally {
            ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(MovieService.class)).detachAppender(appender);
        }
    }

    @Test
    void rejectedUpdateWritesNoAuditLine() {
        var appender = captureLog();
        try {
            updateRejected(input(" ", 100, "ATP", "Drama"));
            assertTrue(appender.list.isEmpty());
        } finally {
            ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(MovieService.class)).detachAppender(appender);
        }
    }

    @Test
    void legacyConstructorCreatesOneElementList() {
        assertEquals(List.of("Drama"), new Movie("T", 100, "Drama", "ATP").getGenres());
    }

}
