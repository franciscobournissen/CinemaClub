package org.example.service;

import org.example.dto.PosterBackfillResultDTO;
import org.example.model.Movie;
import org.example.repository.MovieRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class MoviePosterServiceTest {

    static final String NOT_CONFIGURED = "El servicio de posters no está configurado: falta la clave de TMDB.";

    /** In-memory repository proxy: only findById, findAll and save are used. */
    final Map<Long, Movie> db = new LinkedHashMap<>();
    int saves;
    MovieRepository repo;

    boolean configured = true;
    final Map<String, String> posters = new HashMap<>();
    final List<String> searched = new ArrayList<>();
    boolean finderThrows;
    PosterFinder finder = new PosterFinder() {
        public Optional<String> findPosterUrl(String title) {
            searched.add(title);
            if (finderThrows) throw new RuntimeException("boom");
            return Optional.ofNullable(posters.get(title));
        }
        public boolean isConfigured() { return configured; }
    };
    MoviePosterService service;

    @BeforeEach
    void setUp() {
        repo = (MovieRepository) java.lang.reflect.Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{MovieRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findById" -> Optional.ofNullable(db.get((Long) a[0]));
                    case "findAll" -> new ArrayList<>(db.values());
                    case "save" -> { saves++; Movie mv = (Movie) a[0]; db.put(mv.getId(), mv); yield mv; }
                    default -> throw new UnsupportedOperationException(m.getName());
                });
        service = new MoviePosterService(repo, finder);
    }

    Movie movie(long id, String title, String url) {
        Movie m = new Movie(title, 100, "Drama", "ATP");
        m.setId(id);
        m.setPosterUrl(url);
        db.put(id, m);
        return m;
    }

    @Test
    void createFlowFindsAndStoresPoster() {
        posters.put("Matrix", "https://img/x.jpg");
        Movie m = movie(1, "Matrix", null);
        Movie r = service.assignPoster(m, null);
        assertEquals("https://img/x.jpg", r.getPosterUrl());
        assertEquals("https://img/x.jpg", db.get(1L).getPosterUrl());
        assertEquals(1, saves);
    }

    @Test
    void missLeavesNullAndDoesNotSave() {
        Movie m = movie(1, "Nada", null);
        assertNull(service.assignPoster(m, null).getPosterUrl());
        assertEquals(0, saves);
    }

    @Test
    void notConfiguredReturnsUnchangedWithoutSearching() {
        configured = false;
        Movie m = movie(1, "Matrix", "https://old");
        assertSame(m, service.assignPoster(m, "Other"));
        assertEquals("https://old", m.getPosterUrl());
        assertTrue(searched.isEmpty());
        assertEquals(0, saves);
    }

    @Test
    void titleChangeClearsOldPosterThenSearches() {
        posters.put("Nueva", "https://img/new.jpg");
        Movie m = movie(1, "Nueva", "https://img/old.jpg");
        assertEquals("https://img/new.jpg", service.assignPoster(m, "Vieja").getPosterUrl());
        assertEquals(List.of("Nueva"), searched);
    }

    @Test
    void titleChangeWithMissLeavesPosterClearedAndPersisted() {
        Movie m = movie(1, "Nueva", "https://img/old.jpg");
        assertNull(service.assignPoster(m, "Vieja").getPosterUrl());
        assertNull(db.get(1L).getPosterUrl());
        assertEquals(1, saves);
    }

    @Test
    void sameTitleIgnoringCaseAndSpacesKeepsPosterWithoutSearching() {
        Movie m = movie(1, "matrix", "https://img/old.jpg");
        assertEquals("https://img/old.jpg", service.assignPoster(m, "  MATRIX ").getPosterUrl());
        assertTrue(searched.isEmpty());
        assertEquals(0, saves);
    }

    @Test
    void sameTitleWithoutPosterSearchesAgain() {
        posters.put("Matrix", "https://img/x.jpg");
        Movie m = movie(1, "Matrix", null);
        assertEquals("https://img/x.jpg", service.assignPoster(m, "matrix").getPosterUrl());
    }

    @Test
    void finderExceptionIsSwallowedOnAssign() {
        finderThrows = true;
        Movie m = movie(1, "Matrix", null);
        assertSame(m, assertDoesNotThrow(() -> service.assignPoster(m, null)));
        assertNull(m.getPosterUrl());
    }

    @Test
    void repositoryExceptionIsSwallowedOnAssign() {
        posters.put("Matrix", "https://img/x.jpg");
        MovieRepository failing = (MovieRepository) java.lang.reflect.Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{MovieRepository.class}, (p, m, a) -> { throw new RuntimeException("db down"); });
        Movie m = new Movie("Matrix", 100, "Drama", "ATP");
        m.setId(1L);
        assertDoesNotThrow(() -> new MoviePosterService(failing, finder).assignPoster(m, null));
    }

    @Test
    void refreshReplacesOldUrlWhenFound() {
        posters.put("Matrix", "https://img/new.jpg");
        movie(1, "Matrix", "https://img/old.jpg");
        assertEquals("https://img/new.jpg", service.refresh(1L).orElseThrow().getPosterUrl());
        assertEquals("https://img/new.jpg", db.get(1L).getPosterUrl());
    }

    @Test
    void refreshKeepsOldUrlWhenNothingFound() {
        movie(1, "Matrix", "https://img/old.jpg");
        assertEquals("https://img/old.jpg", service.refresh(1L).orElseThrow().getPosterUrl());
        assertEquals(0, saves);
    }

    @Test
    void refreshUnknownIdIsEmpty() {
        assertTrue(service.refresh(99L).isEmpty());
    }

    @Test
    void refreshSwallowsFinderException() {
        finderThrows = true;
        movie(1, "Matrix", null);
        assertNull(service.refresh(1L).orElseThrow().getPosterUrl());
    }

    @Test
    void refreshAndBackfillThrowIllegalStateWhenNotConfigured() {
        configured = false;
        assertEquals(NOT_CONFIGURED, assertThrows(IllegalStateException.class, () -> service.refresh(1L)).getMessage());
        assertEquals(NOT_CONFIGURED, assertThrows(IllegalStateException.class, () -> service.backfill()).getMessage());
        assertTrue(searched.isEmpty());
    }

    @Test
    void backfillCountsOnlyMoviesWithoutPoster() {
        posters.put("A", "https://img/a.jpg");
        movie(1, "A", null);
        movie(2, "B", null);
        movie(3, "C", "https://img/c.jpg");
        assertEquals(new PosterBackfillResultDTO(2, 1, 1), service.backfill());
        assertEquals("https://img/a.jpg", db.get(1L).getPosterUrl());
        assertNull(db.get(2L).getPosterUrl());
        assertEquals("https://img/c.jpg", db.get(3L).getPosterUrl());
        assertEquals(List.of("A", "B"), searched);
    }

    @Test
    void backfillProcessesAtMost200PerCall() {
        for (long i = 1; i <= 250; i++) movie(i, "T" + i, null);
        PosterBackfillResultDTO r = service.backfill();
        assertEquals(200, r.processed());
        assertEquals(0, r.found());
        assertEquals(200, r.notFound());
        assertEquals(200, searched.size());
    }

    @Test
    void backfillWithFinderExceptionsCountsNotFoundAndContinues() {
        finderThrows = true;
        movie(1, "A", null);
        movie(2, "B", null);
        assertEquals(new PosterBackfillResultDTO(2, 0, 2), service.backfill());
    }

    @Test
    void backfillOnEmptyCatalog() {
        assertEquals(new PosterBackfillResultDTO(0, 0, 0), service.backfill());
    }
}
