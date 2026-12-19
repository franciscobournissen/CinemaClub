package org.example.exception;

import org.example.config.SecurityConfig;
import org.example.controller.*;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.UserRepository;
import org.example.security.JwtAuthFilter;
import org.example.security.JwtService;
import org.example.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {AuthController.class, UserController.class, MovieController.class,
        CinemaFunctionController.class, TicketController.class, RoomController.class})
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-test-secret-test-secret-123456",
        "app.jwt.expiration-minutes=60"})
class ErrorShapesTest {

    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;

    @MockBean AuthService authService;
    @MockBean UserRepository userRepository;
    @MockBean UserService userService;
    @MockBean MovieService movieService;
    @MockBean MoviePosterService moviePosterService;

    /** The poster step is a pass-through here (a bare mock would return null and turn create/update into 404/empty). */
    @org.junit.jupiter.api.BeforeEach
    void posterPassThrough() {
        when(moviePosterService.assignPoster(any(), any())).thenAnswer(i -> i.getArgument(0));
    }
    @MockBean CinemaFunctionService functionService;
    @MockBean TicketService ticketService;
    @MockBean TicketPurchaseService ticketPurchaseService;
    @MockBean CinemaRoomRepository roomRepository;
    @MockBean RoomService roomService;

    private String admin() {
        User u = new User("A", "a@example.com", "hash");
        u.setId(1L);
        u.setRole(Role.ADMIN);
        when(userRepository.findById(1L)).thenReturn(java.util.Optional.of(u));
        return "Bearer " + jwt.generateToken(u);
    }

    private String client() {
        User u = new User("C", "c@example.com", "hash");
        u.setId(2L);
        u.setRole(Role.CLIENT);
        when(userRepository.findById(2L)).thenReturn(java.util.Optional.of(u));
        return "Bearer " + jwt.generateToken(u);
    }

    private ResultActions json(MockHttpServletRequestBuilder b, String body, int status, String msg) throws Exception {
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(body);
        else b.contentType(MediaType.APPLICATION_JSON);
        return mvc.perform(b.header("Authorization", admin()))
                .andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value(msg))
                .andExpect(jsonPath("$.status").value(status))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    private static final String BAD_BODY = "El cuerpo de la solicitud es inválido o está vacío.";

    @Test
    void createMovieIllegalArgumentIsJson400() throws Exception {
        when(movieService.createMovie(any())).thenThrow(new IllegalArgumentException("El título es obligatorio."));
        json(post("/api/movies"), "{}", 400, "El título es obligatorio.");
    }

    @Test
    void createFunctionIllegalArgumentIsJson400() throws Exception {
        when(functionService.createFunction(anyLong(), anyLong(), any()))
                .thenThrow(new IllegalArgumentException("La función debe empezar en el futuro."));
        json(post("/api/functions/movie/1/room/1"), "{}", 400, "La función debe empezar en el futuro.");
    }

    @Test
    void malformedEmptyAndNullBodiesAreJson400() throws Exception {
        json(post("/api/movies"), "{oops", 400, BAD_BODY);
        json(post("/api/rooms"), null, 400, BAD_BODY);
        json(post("/api/rooms"), "null", 400, BAD_BODY);
        json(post("/api/auth/login").with(r -> r), "{oops", 400, BAD_BODY);
        json(post("/api/auth/login"), null, 400, BAD_BODY);
    }

    @Test
    void typeMismatchIsJson400() throws Exception {
        json(get("/api/movies/abc"), null, 400, "Parámetro inválido: id.");
    }

    @Test
    void dataIntegrityViolationIsJson409WithoutLeakingDbMessage() throws Exception {
        when(movieService.deleteMovie(anyLong(), org.mockito.ArgumentMatchers.any()))
                .thenThrow(new DataIntegrityViolationException("violates foreign key constraint fk_secret"));
        json(delete("/api/movies/1"), null, 409, "La operación entra en conflicto con datos existentes.")
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("fk_secret"))));
    }

    @Test
    void securityStatusesAreUnchanged() throws Exception {
        mvc.perform(post("/api/movies").contentType(MediaType.APPLICATION_JSON).content("{oops"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/movies").contentType(MediaType.APPLICATION_JSON).content("{oops")
                        .header("Authorization", client()))
                .andExpect(status().isForbidden());
    }
}
