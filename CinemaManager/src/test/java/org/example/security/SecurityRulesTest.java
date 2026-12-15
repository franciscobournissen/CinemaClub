package org.example.security;

import org.example.config.SecurityConfig;
import org.example.controller.*;
import org.example.exception.GlobalExceptionHandler;
import org.example.dto.AuthResponse;
import org.example.dto.SalesSummaryDTO;
import org.example.dto.SeatDTO;
import org.example.model.Movie;
import org.example.model.Role;
import org.example.model.Ticket;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {AuthController.class, UserController.class, MovieController.class,
        CinemaFunctionController.class, TicketController.class})
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-test-secret-test-secret-123456",
        "app.jwt.expiration-minutes=60"})
class SecurityRulesTest {

    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;

    @MockBean AuthService authService;
    @MockBean UserRepository userRepository;
    @MockBean MovieService movieService;
    @MockBean CinemaFunctionService functionService;
    @MockBean TicketService ticketService;

    private String bearer(long id, Role role) {
        User u = new User("U" + id, "u" + id + "@example.com", "hash");
        u.setId(id);
        u.setRole(role);
        return "Bearer " + jwt.generateToken(u);
    }

    // ---- public ----

    @Test
    void cartelera_isPublic() throws Exception {
        when(movieService.getAllMovies()).thenReturn(List.of(new Movie("Dune", 166, "SciFi", "+13")));
        mvc.perform(get("/api/movies")).andExpect(status().isOk());
        mvc.perform(get("/api/functions")).andExpect(status().isOk());
    }

    @Test
    void login_isPublicAndBadCredentialsIs401() throws Exception {
        when(authService.login(any())).thenThrow(new BadCredentialsException("x"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@a.com\",\"password\":\"bad\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void register_isPublic() throws Exception {
        when(authService.register(any())).thenReturn(new AuthResponse("tok", 5L, "N", "n@n.com", Role.CLIENT));
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"N\",\"email\":\"n@n.com\",\"password\":\"secreta1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("CLIENT"));
    }

    // ---- admin only ----

    @Test
    void users_requiresAdminAndNeverLeaksPassword() throws Exception {
        User u = new User("Ana", "ana@example.com", "super-secret-hash");
        u.setRole(Role.CLIENT);
        when(userRepository.findAll()).thenReturn(List.of(u));

        mvc.perform(get("/api/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/users").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").value("ana@example.com"))
                .andExpect(jsonPath("$[0].password").doesNotExist());
    }

    @Test
    void summary_isAdminOnly() throws Exception {
        when(ticketService.getSalesSummary()).thenReturn(new SalesSummaryDTO(0, 0, 0, List.of()));
        mvc.perform(get("/api/tickets/summary")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/tickets/summary").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/tickets/summary").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk());
    }

    @Test
    void movieAndFunctionWrites_areAdminOnly() throws Exception {
        String movie = "{\"title\":\"X\",\"lengthMin\":100}";
        String fn = "{\"startTime\":\"2030-01-01T20:00:00\",\"price\":100}";
        String client = bearer(2, Role.CLIENT);

        mvc.perform(post("/api/movies").contentType(MediaType.APPLICATION_JSON).content(movie))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/movies").header("Authorization", client)
                        .contentType(MediaType.APPLICATION_JSON).content(movie))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/movies/1").header("Authorization", client)).andExpect(status().isForbidden());
        mvc.perform(post("/api/functions/movie/1/room/1").header("Authorization", client)
                        .contentType(MediaType.APPLICATION_JSON).content(fn))
                .andExpect(status().isForbidden());

        when(movieService.createMovie(any())).thenReturn(new Movie("X", 100, "d", "ATP"));
        mvc.perform(post("/api/movies").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(movie))
                .andExpect(status().isOk());
    }

    // ---- tickets: ownership ----

    @Test
    void buy_requiresLoginAndOnlyForYourself() throws Exception {
        when(ticketService.buyTicket(anyLong(), anyLong(), anyInt(), anyInt())).thenReturn(new Ticket());
        String forUser2 = "{\"userId\":2,\"functionId\":1,\"rowNumber\":1,\"colNumber\":1}";

        mvc.perform(post("/api/tickets/buy").contentType(MediaType.APPLICATION_JSON).content(forUser2))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/tickets/buy").header("Authorization", bearer(3, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(forUser2))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/tickets/buy").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(forUser2))
                .andExpect(status().isOk());
    }

    @Test
    void myTickets_ownerOrAdminOnly() throws Exception {
        when(ticketService.getTicketsByUser(2L)).thenReturn(List.of());
        mvc.perform(get("/api/tickets/user/2")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/tickets/user/2").header("Authorization", bearer(3, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/tickets/user/2").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/tickets/user/2").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk());
    }

    @Test
    void invalidTokenIs401() throws Exception {
        mvc.perform(get("/api/users").header("Authorization", "Bearer garbage"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void occupiedSeats_requiresLoginAndReturnsJson() throws Exception {
        when(functionService.getOccupiedSeats(1L)).thenReturn(List.of(new SeatDTO(5, 5)));
        mvc.perform(get("/api/functions/1/occupied-seats")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/functions/1/occupied-seats").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].rowNumber").value(5))
                .andExpect(jsonPath("$[0].colNumber").value(5));
    }

    @Test
    void occupiedSeats_unknownFunctionIs400() throws Exception {
        when(functionService.getOccupiedSeats(9L)).thenThrow(new IllegalArgumentException("Función no encontrada"));
        mvc.perform(get("/api/functions/9/occupied-seats").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void deleteMovie_adminGets409WhenItHasFunctionsAnd200Otherwise() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        when(movieService.deleteMovie(1L)).thenThrow(new IllegalStateException("No se puede eliminar"));
        mvc.perform(delete("/api/movies/1")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/movies/1").header("Authorization", admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("No se puede eliminar"))
                .andExpect(jsonPath("$.status").value(409));
        when(movieService.deleteMovie(2L)).thenReturn(Optional.of(new Movie("X", 100, "d", "ATP")));
        mvc.perform(delete("/api/movies/2").header("Authorization", admin)).andExpect(status().isOk());
        when(movieService.deleteMovie(3L)).thenReturn(Optional.empty());
        mvc.perform(delete("/api/movies/3").header("Authorization", admin)).andExpect(status().isNotFound());
    }
}
