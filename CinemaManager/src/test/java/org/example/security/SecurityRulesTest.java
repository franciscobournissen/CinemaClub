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
    @MockBean org.example.repository.CinemaRoomRepository roomRepository;
    @MockBean RoomService roomService;

    private String bearer(long id, Role role) {
        User u = new User("U" + id, "u" + id + "@example.com", "hash");
        u.setId(id);
        u.setRole(role);
        when(userRepository.findById(id)).thenReturn(Optional.of(u));
        return "Bearer " + jwt.generateToken(u);
    }

    /** Token claiming tokenRole while the database holds dbRole (or no user at all when dbRole is null). */
    private String bearerWithDb(long id, Role tokenRole, Role dbRole) {
        User claim = new User("U" + id, "u" + id + "@example.com", "hash");
        claim.setId(id);
        claim.setRole(tokenRole);
        String token = jwt.generateToken(claim);
        if (dbRole == null) {
            when(userRepository.findById(id)).thenReturn(Optional.empty());
        } else {
            User db = new User("U" + id, "u" + id + "@example.com", "hash");
            db.setId(id);
            db.setRole(dbRole);
            when(userRepository.findById(id)).thenReturn(Optional.of(db));
        }
        return "Bearer " + token;
    }

    /** Token issued at tokenVersion tokenVersion while the database row holds dbVersion. */
    private String bearerVersions(long id, int tokenVersion, int dbVersion) {
        User claim = new User("U" + id, "u" + id + "@example.com", "hash");
        claim.setId(id);
        claim.setRole(Role.ADMIN);
        claim.setTokenVersion(tokenVersion);
        User db = new User("U" + id, "u" + id + "@example.com", "hash");
        db.setId(id);
        db.setRole(Role.ADMIN);
        db.setTokenVersion(dbVersion);
        when(userRepository.findById(id)).thenReturn(Optional.of(db));
        return "Bearer " + jwt.generateToken(claim);
    }

    /** Pre-deploy token (no tv claim) for a user whose database row holds dbVersion. */
    private String legacyBearer(long id, int dbVersion) {
        String token = io.jsonwebtoken.Jwts.builder()
                .subject(String.valueOf(id))
                .claim("email", "u" + id + "@example.com")
                .claim("role", "ADMIN")
                .issuedAt(new java.util.Date())
                .expiration(new java.util.Date(System.currentTimeMillis() + 60_000))
                .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(
                        "test-secret-test-secret-test-secret-123456".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                .compact();
        User db = new User("U" + id, "u" + id + "@example.com", "hash");
        db.setId(id);
        db.setRole(Role.ADMIN);
        db.setTokenVersion(dbVersion);
        when(userRepository.findById(id)).thenReturn(Optional.of(db));
        return "Bearer " + token;
    }

    // ---- token version (invalidation on password change) ----

    @Test
    void matchingTokenVersionIs200() throws Exception {
        when(userService.findAll()).thenReturn(List.of());
        mvc.perform(get("/api/users").header("Authorization", bearerVersions(1, 4, 4)))
                .andExpect(status().isOk());
    }

    @Test
    void staleTokenVersionIs401OnProtectedEndpoints() throws Exception {
        when(userService.findAll()).thenReturn(List.of());
        String stale = bearerVersions(1, 0, 1);
        mvc.perform(get("/api/users").header("Authorization", stale)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/functions/1/occupied-seats").header("Authorization", stale))
                .andExpect(status().isUnauthorized());
        org.mockito.Mockito.verifyNoInteractions(userService);
    }

    @Test
    void tokenFromTheFutureVersionIsAlsoRejected() throws Exception {
        mvc.perform(get("/api/users").header("Authorization", bearerVersions(1, 5, 2)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenWithoutTvIsAcceptedWhenDbVersionIsZeroAndRejectedWhenGreater() throws Exception {
        when(userService.findAll()).thenReturn(List.of());
        mvc.perform(get("/api/users").header("Authorization", legacyBearer(1, 0))).andExpect(status().isOk());
        mvc.perform(get("/api/users").header("Authorization", legacyBearer(1, 1))).andExpect(status().isUnauthorized());
    }

    @Test
    void passwordChangeOfOneUserDoesNotAffectAnotherUsersToken() throws Exception {
        when(userService.findAll()).thenReturn(List.of());
        String changedUser = bearerVersions(1, 0, 1);
        String otherUser = bearerVersions(2, 0, 0);
        mvc.perform(get("/api/users").header("Authorization", changedUser)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users").header("Authorization", otherUser)).andExpect(status().isOk());
    }

    @Test
    void tokenIssuedAfterTheChangeWorks() throws Exception {
        when(userService.findAll()).thenReturn(List.of());
        mvc.perform(get("/api/users").header("Authorization", bearerVersions(1, 1, 1))).andExpect(status().isOk());
    }

    @Test
    void tokenVersionIsNeverSerializedNorSettableFromBody() throws Exception {
        User u = new User("Ana", "ana@example.com", "super-secret-hash");
        u.setRole(Role.CLIENT);
        u.setTokenVersion(9);
        when(userService.findAll()).thenReturn(List.of(u));
        when(userService.create(any(), eq(1L))).thenReturn(u);
        when(userService.update(eq(5L), any(), eq(1L))).thenReturn(Optional.of(u));
        String admin = bearer(1, Role.ADMIN);

        for (var res : List.of(
                mvc.perform(get("/api/users").header("Authorization", admin)).andReturn(),
                mvc.perform(post("/api/users").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ana\",\"email\":\"ana@example.com\",\"password\":\"secreta1\",\"tokenVersion\":5}")).andReturn(),
                mvc.perform(put("/api/users/5").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ana\",\"email\":\"ana@example.com\",\"token_version\":5}")).andReturn())) {
            String body = res.getResponse().getContentAsString();
            org.junit.jupiter.api.Assertions.assertEquals(200, res.getResponse().getStatus());
            org.junit.jupiter.api.Assertions.assertFalse(body.contains("tokenVersion"), body);
            org.junit.jupiter.api.Assertions.assertFalse(body.contains("token_version"), body);
            org.junit.jupiter.api.Assertions.assertFalse(body.contains("super-secret-hash"), body);
        }
    }

    @Test
    void userEntityIgnoresTokenVersionWhenDeserialized() throws Exception {
        User parsed = new com.fasterxml.jackson.databind.ObjectMapper()
                .configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                .readValue("{\"name\":\"A\",\"tokenVersion\":7}", User.class);
        org.junit.jupiter.api.Assertions.assertEquals(0, parsed.getTokenVersion());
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
        when(authService.login(any(), any())).thenThrow(new BadCredentialsException("x"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@a.com\",\"password\":\"bad\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void login_tooManyAttemptsIs429WithErrorShapeAndRetryAfterHeader() throws Exception {
        when(authService.login(any(), any()))
                .thenThrow(new org.example.exception.TooManyLoginAttemptsException(125));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@a.com\",\"password\":\"bad\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "125"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("Demasiados intentos fallidos. Probá de nuevo en 3 minutos."))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.timestamp").isNotEmpty());
    }

    @Test
    void login_usesOnlyTheRemoteAddressAndIgnoresForwardedHeaders() throws Exception {
        when(authService.login(any(), any())).thenReturn(new AuthResponse("tok", 5L, "N", "n@n.com", Role.CLIENT));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"n@n.com\",\"password\":\"secreta1\"}")
                        .header("X-Forwarded-For", "6.6.6.6")
                        .header("X-Real-IP", "7.7.7.7")
                        .header("Forwarded", "for=8.8.8.8")
                        .with(r -> {
                            r.setRemoteAddr("10.1.2.3");
                            return r;
                        }))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("tok"))
                .andExpect(jsonPath("$.userId").value(5))
                .andExpect(jsonPath("$.name").value("N"))
                .andExpect(jsonPath("$.email").value("n@n.com"))
                .andExpect(jsonPath("$.role").value("CLIENT"));
        org.mockito.Mockito.verify(authService).login(
                new org.example.dto.LoginRequest("n@n.com", "secreta1"), "10.1.2.3");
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
        when(userService.findAll()).thenReturn(List.of(u));

        mvc.perform(get("/api/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/users").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").value("ana@example.com"))
                .andExpect(jsonPath("$[0].password").doesNotExist());
    }

    // ---- role/user changes take effect immediately ----

    @Test
    void demotedUsersOldAdminTokenIsForbiddenOnAdminEndpoints() throws Exception {
        String stale = bearerWithDb(1, Role.ADMIN, Role.CLIENT);
        mvc.perform(get("/api/users").header("Authorization", stale)).andExpect(status().isForbidden());
        mvc.perform(get("/api/rooms").header("Authorization", stale)).andExpect(status().isForbidden());
    }

    @Test
    void roleInTokenIsIgnoredInFavorOfDatabase() throws Exception {
        String promoted = bearerWithDb(2, Role.CLIENT, Role.ADMIN);
        when(userService.findAll()).thenReturn(List.of());
        mvc.perform(get("/api/users").header("Authorization", promoted)).andExpect(status().isOk());
    }

    @Test
    void deletedUsersTokenIs401() throws Exception {
        String ghost = bearerWithDb(7, Role.ADMIN, null);
        mvc.perform(get("/api/users").header("Authorization", ghost)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/functions/1/occupied-seats").header("Authorization", ghost))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void principalRoleComesFromDatabaseForOwnershipChecks() throws Exception {
        // token says ADMIN but DB says CLIENT: cannot read someone else's tickets
        String stale = bearerWithDb(3, Role.ADMIN, Role.CLIENT);
        mvc.perform(get("/api/tickets/user/2").header("Authorization", stale)).andExpect(status().isForbidden());
    }

    // ---- user management ----

    @Test
    void createUser_authAndStatuses() throws Exception {
        String body = "{\"name\":\"Ana\",\"email\":\"ana@example.com\",\"password\":\"secreta1\",\"role\":\"CLIENT\"}";
        mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/users").header("Authorization", bearer(2, Role.CLIENT))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        org.mockito.Mockito.verifyNoInteractions(userService);

        User created = new User("Ana", "ana@example.com", "super-secret-hash");
        created.setId(10L);
        created.setRole(Role.CLIENT);
        when(userService.create(any(), eq(1L))).thenReturn(created);
        mvc.perform(post("/api/users").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.email").value("ana@example.com"))
                .andExpect(jsonPath("$.role").value("CLIENT"))
                .andExpect(jsonPath("$.password").doesNotExist());
        org.mockito.Mockito.verify(userService).create(new org.example.dto.UserCreateRequest(
                "Ana", "ana@example.com", "secreta1", Role.CLIENT), 1L);

        when(userService.create(any(), eq(1L))).thenThrow(new IllegalStateException("Ya existe una cuenta con ese email."));
        mvc.perform(post("/api/users").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("Ya existe una cuenta con ese email."));
        when(userService.create(any(), eq(1L))).thenThrow(new IllegalArgumentException("El email no es válido."));
        mvc.perform(post("/api/users").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("El email no es válido."));
    }

    @Test
    void createAndUpdateUser_malformedOrMissingBodyIsJson400() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        for (String body : new String[]{"{not json", "", "{\"role\":\"SUPERADMIN\"}"}) {
            mvc.perform(post("/api/users").header("Authorization", admin)
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
            mvc.perform(put("/api/users/5").header("Authorization", admin)
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
        }
        mvc.perform(post("/api/users").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content("null"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/users/abc").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        org.mockito.Mockito.verifyNoInteractions(userService);
    }

    @Test
    void updateUser_authAndStatuses() throws Exception {
        String body = "{\"name\":\"Ana\",\"email\":\"ana@example.com\",\"role\":\"ADMIN\",\"newPassword\":\"nueva123\"}";
        mvc.perform(put("/api/users/5").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/users/5").header("Authorization", bearer(2, Role.CLIENT))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        org.mockito.Mockito.verifyNoInteractions(userService);

        String admin = bearer(1, Role.ADMIN);
        User updated = new User("Ana", "ana@example.com", "super-secret-hash");
        updated.setId(5L);
        updated.setRole(Role.ADMIN);
        when(userService.update(eq(5L), any(), eq(1L))).thenReturn(Optional.of(updated));
        mvc.perform(put("/api/users/5").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("super-secret-hash"))));
        org.mockito.Mockito.verify(userService).update(5L, new org.example.dto.UserUpdateRequest(
                "Ana", "ana@example.com", Role.ADMIN, "nueva123"), 1L);

        when(userService.update(eq(9L), any(), eq(1L))).thenReturn(Optional.empty());
        mvc.perform(put("/api/users/9").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
        when(userService.update(eq(6L), any(), eq(1L))).thenThrow(new IllegalStateException("No podés cambiar tu propio rol."));
        mvc.perform(put("/api/users/6").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("No podés cambiar tu propio rol."));
        when(userService.update(eq(7L), any(), eq(1L))).thenThrow(new IllegalArgumentException("El nombre es obligatorio."));
        mvc.perform(put("/api/users/7").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("El nombre es obligatorio."));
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
    void deleteMovie_adminOnlyAlways200Or404AndPassesActor() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(delete("/api/movies/1")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/movies/1").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verify(movieService, org.mockito.Mockito.never()).deleteMovie(any(), any());
        when(movieService.deleteMovie(2L, 1L)).thenReturn(Optional.of(new Movie("X", 100, "d", "ATP")));
        mvc.perform(delete("/api/movies/2").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("X"));
        org.mockito.Mockito.verify(movieService).deleteMovie(2L, 1L);
        when(movieService.deleteMovie(3L, 1L)).thenReturn(Optional.empty());
        mvc.perform(delete("/api/movies/3").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
    }


    @Test
    void updateMovie_adminOnlyWith200And404AndPassesActor() throws Exception {
        String body = "{\"title\":\"X\",\"lengthMin\":100,\"genres\":[\"Drama\"]}";
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(put("/api/movies/1").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/movies/1").header("Authorization", bearer(2, Role.CLIENT))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        org.mockito.Mockito.verify(movieService, org.mockito.Mockito.never()).updateMovie(any(), any(), any());
        when(movieService.updateMovie(eq(2L), any(), eq(1L))).thenReturn(Optional.of(new Movie("X", 100, "d", "ATP")));
        mvc.perform(put("/api/movies/2").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("X"));
        org.mockito.Mockito.verify(movieService).updateMovie(eq(2L), any(), eq(1L));
        when(movieService.updateMovie(eq(3L), any(), eq(1L))).thenReturn(Optional.empty());
        mvc.perform(put("/api/movies/3").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
        when(movieService.updateMovie(eq(4L), any(), eq(1L))).thenThrow(new IllegalArgumentException("El título es obligatorio."));
        mvc.perform(put("/api/movies/4").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("El título es obligatorio."));
        when(movieService.updateMovie(eq(5L), any(), eq(1L))).thenThrow(new IllegalStateException("choque"));
        mvc.perform(put("/api/movies/5").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("choque"));
    }

    @Test
    void deleteFunction_adminOnlyWith200And404AndPassesActor() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(delete("/api/functions/1")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/functions/1").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verify(functionService, org.mockito.Mockito.never()).deleteFunction(any(), any());
        when(functionService.deleteFunction(9L, 1L)).thenReturn(Optional.empty());
        mvc.perform(delete("/api/functions/9").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
        when(functionService.deleteFunction(3L, 1L)).thenReturn(Optional.of(new org.example.model.CinemaFunction()));
        mvc.perform(delete("/api/functions/3").header("Authorization", admin)).andExpect(status().isOk());
        org.mockito.Mockito.verify(functionService).deleteFunction(3L, 1L);
    }

    @Test
    void roomImpact_adminOnly() throws Exception {
        when(roomService.getDeleteImpact(1L)).thenReturn(Optional.of(new org.example.dto.RoomImpactDTO(3, 2, 10, 4)));
        when(roomService.getDeleteImpact(9L)).thenReturn(Optional.empty());
        mvc.perform(get("/api/rooms/1/impact")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/rooms/1/impact").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verify(roomService, org.mockito.Mockito.never()).getDeleteImpact(any());
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(get("/api/rooms/1/impact").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.functions").value(3))
                .andExpect(jsonPath("$.upcomingFunctions").value(2))
                .andExpect(jsonPath("$.ticketsSold").value(10))
                .andExpect(jsonPath("$.upcomingTicketsSold").value(4));
        mvc.perform(get("/api/rooms/9/impact").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
    }

    @Test
    void movieImpact_adminOnly() throws Exception {
        when(movieService.getDeleteImpact(1L)).thenReturn(Optional.of(new org.example.dto.MovieImpactDTO(3, 2, 10, 4)));
        when(movieService.getDeleteImpact(9L)).thenReturn(Optional.empty());
        mvc.perform(get("/api/movies/1/impact")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/movies/1/impact").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verify(movieService, org.mockito.Mockito.never()).getDeleteImpact(any());
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(get("/api/movies/1/impact").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.functions").value(3))
                .andExpect(jsonPath("$.upcomingFunctions").value(2))
                .andExpect(jsonPath("$.ticketsSold").value(10))
                .andExpect(jsonPath("$.upcomingTicketsSold").value(4));
        mvc.perform(get("/api/movies/9/impact").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
    }

    @Test
    void functionImpact_adminOnly() throws Exception {
        when(functionService.getDeleteImpact(1L)).thenReturn(Optional.of(new org.example.dto.FunctionImpactDTO(5, true)));
        when(functionService.getDeleteImpact(9L)).thenReturn(Optional.empty());
        mvc.perform(get("/api/functions/1/impact")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/functions/1/impact").header("Authorization", bearer(2, Role.CLIENT)))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verify(functionService, org.mockito.Mockito.never()).getDeleteImpact(any());
        String admin = bearer(1, Role.ADMIN);
        mvc.perform(get("/api/functions/1/impact").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketsSold").value(5))
                .andExpect(jsonPath("$.started").value(true));
        mvc.perform(get("/api/functions/9/impact").header("Authorization", admin))
                .andExpect(status().isNotFound()).andExpect(content().string(""));
    }

    @Test
    void publicGetsStayPublicAfterImpactRule() throws Exception {
        Movie dune = new Movie("Dune", 166, "SciFi", "+13");
        when(movieService.getAllMovies()).thenReturn(List.of(dune));
        when(movieService.getMovieById(1L)).thenReturn(Optional.of(dune));
        when(functionService.getAllFunctions()).thenReturn(List.of());
        mvc.perform(get("/api/movies")).andExpect(status().isOk());
        mvc.perform(get("/api/movies/1")).andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Dune"));
        mvc.perform(get("/api/functions")).andExpect(status().isOk());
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

        when(roomService.deleteRoom(1L, 1L)).thenReturn(Optional.of(room));
        mvc.perform(delete("/api/rooms/1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Sala X"));
        org.mockito.Mockito.verify(roomService).deleteRoom(1L, 1L);
        when(roomService.deleteRoom(9L, 1L)).thenReturn(Optional.empty());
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

    @Test
    void roomJson_includesDisabledSeatsAndNotCapacity() throws Exception {
        org.example.model.CinemaRoom r = new org.example.model.CinemaRoom("Sala 1", 8, 10);
        org.example.model.CinemaRoom r2 = new org.example.model.CinemaRoom("Sala 2", 2, 2);
        r2.replaceDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new org.example.model.SeatPosition(1, 2))));
        when(roomService.getAllRooms()).thenReturn(List.of(r, r2));
        mvc.perform(get("/api/rooms").header("Authorization", bearer(1, Role.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].disabledSeats").isArray())
                .andExpect(jsonPath("$[0].disabledSeats").isEmpty())
                .andExpect(jsonPath("$[0].capacity").doesNotExist())
                .andExpect(jsonPath("$[1].disabledSeats[0].rowNumber").value(1))
                .andExpect(jsonPath("$[1].disabledSeats[0].colNumber").value(2));
    }

    @Test
    void roomBody_distinguishesAbsentFromEmptyList() throws Exception {
        String admin = bearer(1, Role.ADMIN);
        var captor = org.mockito.ArgumentCaptor.forClass(org.example.model.CinemaRoom.class);
        when(roomService.updateRoom(eq(1L), any())).thenReturn(Optional.of(new org.example.model.CinemaRoom("S", 5, 5)));
        mvc.perform(put("/api/rooms/1").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"S\",\"totalRows\":5,\"totalCols\":5}")).andExpect(status().isOk());
        mvc.perform(put("/api/rooms/1").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"S\",\"totalRows\":5,\"totalCols\":5,\"disabledSeats\":[]}")).andExpect(status().isOk());
        mvc.perform(put("/api/rooms/1").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"S\",\"totalRows\":5,\"totalCols\":5,\"disabledSeats\":[{\"rowNumber\":1,\"colNumber\":2}]}")).andExpect(status().isOk());
        org.mockito.Mockito.verify(roomService, org.mockito.Mockito.times(3)).updateRoom(eq(1L), captor.capture());
        var all = captor.getAllValues();
        org.junit.jupiter.api.Assertions.assertFalse(all.get(0).isDisabledSeatsSpecified());
        org.junit.jupiter.api.Assertions.assertTrue(all.get(1).isDisabledSeatsSpecified());
        org.junit.jupiter.api.Assertions.assertTrue(all.get(1).getDisabledSeats().isEmpty());
        org.junit.jupiter.api.Assertions.assertEquals(1, all.get(2).getDisabledSeats().size());
    }
}
