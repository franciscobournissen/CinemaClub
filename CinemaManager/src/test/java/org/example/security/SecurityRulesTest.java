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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {AuthController.class, UserController.class, MovieController.class,
        CinemaFunctionController.class, TicketController.class, RoomController.class})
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
    @MockBean org.example.repository.CinemaRoomRepository roomRepository;
    @MockBean RoomService roomService;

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
        when(ticketService.getSalesSummary()).thenReturn(new SalesSummaryDTO(0, 0, 0, List.of(), List.of(), List.of(), List.of()));
        mvc.perform(get("/api/tickets/summary")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/tickets/summary").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/tickets/summary").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.topMovies").isArray())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.dailySales").isArray())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.upcomingFunctions").isArray());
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
    void buy_startedFunctionIs409Json() throws Exception {
        when(ticketService.buyTicket(anyLong(), anyLong(), anyInt(), anyInt())).thenThrow(new IllegalStateException(
                "La función de «Dune» ya comenzó (20/12 20:00); no se pueden comprar entradas."));
        mvc.perform(post("/api/tickets/buy").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":2,\"functionId\":1,\"rowNumber\":1,\"colNumber\":1}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error").value("La función de «Dune» ya comenzó (20/12 20:00); no se pueden comprar entradas."));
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

    @Test
    void deleteFunction_adminOnlyWith404And409() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(delete("/api/functions/1")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/functions/1").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        when(functionService.deleteFunction(9L)).thenReturn(Optional.empty());
        mvc.perform(delete("/api/functions/9").header("Authorization", admin)).andExpect(status().isNotFound());
        when(functionService.deleteFunction(2L)).thenThrow(new IllegalStateException("tiene 3 entradas vendidas"));
        mvc.perform(delete("/api/functions/2").header("Authorization", admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("tiene 3 entradas vendidas"));
        when(functionService.deleteFunction(3L)).thenReturn(Optional.of(new org.example.model.CinemaFunction()));
        mvc.perform(delete("/api/functions/3").header("Authorization", admin)).andExpect(status().isOk());
    }

    @Test
    void checkFunction_adminOnly() throws Exception {
        String body = "{\"movieId\":1,\"roomId\":1,\"startTime\":\"2030-01-01T20:00:00\",\"price\":100}";
        when(functionService.checkFunction(any())).thenReturn(new org.example.dto.FunctionCheckResponse(
                java.time.LocalDateTime.parse("2030-01-01T22:00:00"), List.of("x")));
        mvc.perform(post("/api/functions/check").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/functions/check").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/functions/check").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.errors[0]").value("x"))
                .andExpect(jsonPath("$.endTime").exists());
        when(functionService.checkFunction(any())).thenThrow(new IllegalArgumentException("Sala no encontrada con ID: 1"));
        mvc.perform(post("/api/functions/check").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createFunction_overlapIs409ForAdmin() throws Exception {
        String fn = "{\"startTime\":\"2030-01-01T20:00:00\",\"price\":100}";
        when(functionService.createFunction(anyLong(), anyLong(), any())).thenThrow(new IllegalStateException("ocupada"));
        mvc.perform(post("/api/functions/movie/1/room/1").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(fn))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ocupada"));
    }

    @Test
    void rooms_adminOnly() throws Exception {
        when(roomService.getAllRooms()).thenReturn(List.of(new org.example.model.CinemaRoom("Sala 1", 8, 10)));
        mvc.perform(get("/api/rooms")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/rooms").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/rooms").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Sala 1"))
                .andExpect(jsonPath("$[0].totalRows").value(8))
                .andExpect(jsonPath("$[0].totalCols").value(10));
    }

    @Test
    void roomWrites_adminOnlyWithStatuses() throws Exception {
        String body = "{\"name\":\"Sala X\",\"totalRows\":5,\"totalCols\":6}";
        String client = bearer(2, Role.CLIENT);
        String admin = bearer(1, Role.ADMIN);
        org.example.model.CinemaRoom room = new org.example.model.CinemaRoom("Sala X", 5, 6);

        mvc.perform(post("/api/rooms").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/rooms/1").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/rooms/1")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/rooms").header("Authorization", client)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(put("/api/rooms/1").header("Authorization", client)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/rooms/1").header("Authorization", client)).andExpect(status().isForbidden());

        when(roomService.createRoom(any())).thenReturn(room);
        mvc.perform(post("/api/rooms").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sala X"))
                .andExpect(jsonPath("$.totalRows").value(5))
                .andExpect(jsonPath("$.totalCols").value(6));

        when(roomService.updateRoom(eq(1L), any())).thenReturn(Optional.of(room));
        mvc.perform(put("/api/rooms/1").header("Authorization", admin)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        when(roomService.updateRoom(eq(9L), any())).thenReturn(Optional.empty());
        mvc.perform(put("/api/rooms/9").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound()).andExpect(content().string(""));

        when(roomService.deleteRoom(1L)).thenReturn(Optional.of(room));
        mvc.perform(delete("/api/rooms/1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Sala X"));
        when(roomService.deleteRoom(9L)).thenReturn(Optional.empty());
        mvc.perform(delete("/api/rooms/9").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
    }

    @Test
    void roomWrites_serviceErrorsFlowThroughHandlerAsJson() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        String body = "{\"name\":\"Sala X\",\"totalRows\":99,\"totalCols\":6}";
        when(roomService.createRoom(any())).thenThrow(new IllegalArgumentException("Las filas deben estar entre 1 y 30."));
        mvc.perform(post("/api/rooms").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Las filas deben estar entre 1 y 30."))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.timestamp").exists());
        when(roomService.updateRoom(eq(1L), any())).thenThrow(new IllegalStateException("hay entradas vendidas"));
        mvc.perform(put("/api/rooms/1").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("hay entradas vendidas"))
                .andExpect(jsonPath("$.status").value(409));
        when(roomService.deleteRoom(1L)).thenThrow(new IllegalStateException("tiene 3 funciones programadas"));
        mvc.perform(delete("/api/rooms/1").header("Authorization", admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("tiene 3 funciones programadas"));
    }

    @Test
    void updateFunction_adminOnlyWith200_404_409_400() throws Exception {
        String body = "{\"movieId\":1,\"roomId\":1,\"startTime\":\"2030-01-01T20:00:00\",\"price\":150}";
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(put("/api/functions/1").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/functions/1").header("Authorization", bearer(2, Role.CLIENT))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        org.mockito.Mockito.verifyNoInteractions(functionService);

        org.example.model.CinemaFunction f = new org.example.model.CinemaFunction(
                new Movie("Dune", 120, "d", "ATP"), new org.example.model.CinemaRoom("Sala 1", 5, 5),
                java.time.LocalDateTime.parse("2030-01-01T20:00:00"), 150);
        when(functionService.updateFunction(eq(1L), any())).thenReturn(Optional.of(f));
        mvc.perform(put("/api/functions/1").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.price").value(150));
        when(functionService.updateFunction(eq(9L), any())).thenReturn(Optional.empty());
        mvc.perform(put("/api/functions/9").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
        when(functionService.updateFunction(eq(2L), any())).thenThrow(new IllegalStateException("ya comenzó"));
        mvc.perform(put("/api/functions/2").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ya comenzó"))
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.timestamp").exists());
        when(functionService.updateFunction(eq(3L), any())).thenThrow(new IllegalArgumentException("El precio debe ser mayor a 0."));
        mvc.perform(put("/api/functions/3").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("El precio debe ser mayor a 0."));
    }

    @Test
    void checkFunction_bodyWithAndWithoutFunctionIdDeserializesAndReturnsTicketsSold() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        when(functionService.checkFunction(any())).thenReturn(new org.example.dto.FunctionCheckResponse(
                java.time.LocalDateTime.parse("2030-01-01T22:00:00"), List.of(), 3));
        mvc.perform(post("/api/functions/check").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"movieId\":1,\"roomId\":1,\"startTime\":\"2030-01-01T20:00:00\",\"price\":100,\"functionId\":5}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ticketsSold").value(3));
        org.mockito.Mockito.verify(functionService).checkFunction(new org.example.dto.FunctionCheckRequest(
                1L, 1L, java.time.LocalDateTime.parse("2030-01-01T20:00:00"), 100, 5L));
        mvc.perform(post("/api/functions/check").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"movieId\":1,\"roomId\":1,\"startTime\":\"2030-01-01T20:00:00\",\"price\":100}"))
                .andExpect(status().isOk());
        org.mockito.Mockito.verify(functionService).checkFunction(new org.example.dto.FunctionCheckRequest(
                1L, 1L, java.time.LocalDateTime.parse("2030-01-01T20:00:00"), 100));
    }
}
