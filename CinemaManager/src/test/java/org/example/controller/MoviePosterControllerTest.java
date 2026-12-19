package org.example.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.config.SecurityConfig;
import org.example.dto.PosterBackfillResultDTO;
import org.example.exception.GlobalExceptionHandler;
import org.example.model.CinemaFunction;
import org.example.model.Movie;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.security.JwtAuthFilter;
import org.example.security.JwtService;
import org.example.service.MoviePosterService;
import org.example.service.MovieService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = MovieController.class)
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-test-secret-test-secret-123456",
        "app.jwt.expiration-minutes=60"})
class MoviePosterControllerTest {

    static final String NOT_CONFIGURED = "El servicio de posters no está configurado: falta la clave de TMDB.";

    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper mapper;

    @MockBean UserRepository userRepository;
    @MockBean MovieService movieService;
    @MockBean MoviePosterService posterService;

    private String token(long id, Role role) {
        User u = new User("U" + id, "u" + id + "@example.com", "hash");
        u.setId(id);
        u.setRole(role);
        when(userRepository.findById(id)).thenReturn(Optional.of(u));
        return "Bearer " + jwt.generateToken(u);
    }

    private Movie movie(long id, String title, String url) {
        Movie m = new Movie(title, 100, "Drama", "ATP");
        m.setId(id);
        m.setPosterUrl(url);
        return m;
    }

    private static final String BODY = "{\"title\":\"Matrix\",\"lengthMin\":120,\"genres\":[\"Accion\"]}";

    // ---- JSON shape ----

    @Test
    void movieJsonExposesPosterUrlOrNull() throws Exception {
        assertEquals("https://i/x.jpg", mapper.readTree(mapper.writeValueAsString(movie(1, "A", "https://i/x.jpg"))).get("posterUrl").asText());
        assertTrue(mapper.readTree(mapper.writeValueAsString(movie(1, "A", null))).get("posterUrl").isNull());
    }

    @Test
    void posterUrlIsReadOnlyInRequestBodies() throws Exception {
        Movie m = mapper.readValue("{\"title\":\"A\",\"posterUrl\":\"https://evil.com/x.jpg\"}", Movie.class);
        assertNull(m.getPosterUrl());
    }

    @Test
    void functionJsonNestsMovieWithPosterUrl() throws Exception {
        CinemaFunction f = new CinemaFunction();
        f.setMovie(movie(1, "A", "https://i/x.jpg"));
        assertEquals("https://i/x.jpg", mapper.readTree(mapper.writeValueAsString(f)).get("movie").get("posterUrl").asText());
    }

    @Test
    void publicGetCarriesPosterUrl() throws Exception {
        when(movieService.getMovieById(1L)).thenReturn(Optional.of(movie(1, "A", "https://i/x.jpg")));
        mvc.perform(get("/api/movies/1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.posterUrl").value("https://i/x.jpg"));
    }

    // ---- create / update wiring ----

    @Test
    void createReturnsMovieWithPosterAndIgnoresInjectedUrl() throws Exception {
        Movie saved = movie(5, "Matrix", null);
        when(movieService.createMovie(any())).thenReturn(saved);
        when(posterService.assignPoster(same(saved), isNull())).thenAnswer(i -> {
            saved.setPosterUrl("https://i/m.jpg");
            return saved;
        });
        mvc.perform(post("/api/movies").header("Authorization", token(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Matrix\",\"lengthMin\":120,\"genres\":[\"Accion\"],\"posterUrl\":\"https://evil.com/x.jpg\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.posterUrl").value("https://i/m.jpg"));
        ArgumentCaptor<Movie> cap = ArgumentCaptor.forClass(Movie.class);
        verify(movieService).createMovie(cap.capture());
        assertNull(cap.getValue().getPosterUrl());
    }

    @Test
    void updatePassesPreviousTitleToAssignPoster() throws Exception {
        Movie before = movie(5, "Vieja", "https://i/old.jpg");
        Movie updated = movie(5, "Matrix", "https://i/old.jpg");
        Movie finalM = movie(5, "Matrix", "https://i/new.jpg");
        when(movieService.getMovieById(5L)).thenReturn(Optional.of(before));
        when(movieService.updateMovie(eq(5L), any(), any())).thenReturn(Optional.of(updated));
        when(posterService.assignPoster(same(updated), eq("Vieja"))).thenReturn(finalM);
        mvc.perform(put("/api/movies/5").header("Authorization", token(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.posterUrl").value("https://i/new.jpg"));
    }

    @Test
    void updateUnknownIdStays404() throws Exception {
        when(movieService.getMovieById(9L)).thenReturn(Optional.empty());
        when(movieService.updateMovie(eq(9L), any(), any())).thenReturn(Optional.empty());
        mvc.perform(put("/api/movies/9").header("Authorization", token(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isNotFound());
        verifyNoInteractions(posterService);
    }

    // ---- refresh ----

    @Test
    void refreshAsAdminReturnsMovie() throws Exception {
        when(posterService.refresh(5L)).thenReturn(Optional.of(movie(5, "Matrix", null)));
        mvc.perform(post("/api/movies/5/poster/refresh").header("Authorization", token(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.posterUrl").value((Object) null));
    }

    @Test
    void refreshUnknownIdIs404WithEmptyBody() throws Exception {
        when(posterService.refresh(9L)).thenReturn(Optional.empty());
        mvc.perform(post("/api/movies/9/poster/refresh").header("Authorization", token(1, Role.ADMIN)))
                .andExpect(status().isNotFound())
                .andExpect(content().string(""));
    }

    @Test
    void refreshNotConfiguredIs409() throws Exception {
        when(posterService.refresh(5L)).thenThrow(new IllegalStateException(NOT_CONFIGURED));
        mvc.perform(post("/api/movies/5/poster/refresh").header("Authorization", token(1, Role.ADMIN)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(NOT_CONFIGURED))
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void refreshSecurity() throws Exception {
        mvc.perform(post("/api/movies/5/poster/refresh")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/movies/5/poster/refresh").header("Authorization", token(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        verifyNoInteractions(posterService);
    }

    // ---- backfill ----

    @Test
    void backfillAsAdminReturnsCounts() throws Exception {
        when(posterService.backfill()).thenReturn(new PosterBackfillResultDTO(3, 2, 1));
        mvc.perform(post("/api/movies/posters/backfill").header("Authorization", token(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.processed").value(3))
                .andExpect(jsonPath("$.found").value(2))
                .andExpect(jsonPath("$.notFound").value(1));
    }

    @Test
    void backfillNotConfiguredIs409() throws Exception {
        when(posterService.backfill()).thenThrow(new IllegalStateException(NOT_CONFIGURED));
        mvc.perform(post("/api/movies/posters/backfill").header("Authorization", token(1, Role.ADMIN)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(NOT_CONFIGURED));
    }

    @Test
    void backfillSecurity() throws Exception {
        mvc.perform(post("/api/movies/posters/backfill")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/movies/posters/backfill").header("Authorization", token(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        verifyNoInteractions(posterService);
    }
}
