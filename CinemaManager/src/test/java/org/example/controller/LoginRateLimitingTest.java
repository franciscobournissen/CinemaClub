package org.example.controller;

import org.example.config.ClockConfig;
import org.example.config.SecurityConfig;
import org.example.exception.GlobalExceptionHandler;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.security.JwtAuthFilter;
import org.example.security.JwtService;
import org.example.service.AuthService;
import org.example.service.LoginAttemptService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Login rate limiting end to end through the real controller, service, limiter and exception handler. */
@WebMvcTest(controllers = AuthController.class)
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class, GlobalExceptionHandler.class,
        AuthService.class, LoginAttemptService.class, ClockConfig.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-test-secret-test-secret-123456",
        "app.jwt.expiration-minutes=60"})
class LoginRateLimitingTest {

    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder encoder;

    @MockBean UserRepository userRepository;

    private ResultActions login(String email, String password, String remoteAddr, String forwardedFor) throws Exception {
        var req = post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}")
                .with(r -> {
                    r.setRemoteAddr(remoteAddr);
                    return r;
                });
        if (forwardedFor != null) {
            req = req.header("X-Forwarded-For", forwardedFor);
        }
        return mvc.perform(req);
    }

    private ResultActions login(String email, String password, String remoteAddr) throws Exception {
        return login(email, password, remoteAddr, null);
    }

    private void stubAna() {
        User ana = new User("Ana", "ana@example.com", encoder.encode("demo1234"));
        ana.setId(3L);
        ana.setRole(Role.CLIENT);
        when(userRepository.findByEmail("ana@example.com")).thenReturn(Optional.of(ana));
        when(userRepository.findByEmail("nadie@example.com")).thenReturn(Optional.empty());
    }

    @Test
    void normalLoginResponsesAreUnchanged() throws Exception {
        stubAna();
        login("ana@example.com", "demo1234", "10.0.0.1")
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Retry-After"))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.userId").value(3))
                .andExpect(jsonPath("$.name").value("Ana"))
                .andExpect(jsonPath("$.email").value("ana@example.com"))
                .andExpect(jsonPath("$.role").value("CLIENT"));
        for (String email : new String[]{"ana@example.com", "nadie@example.com"}) {
            login(email, "incorrecta", "10.0.0.2")
                    .andExpect(status().isUnauthorized())
                    .andExpect(header().doesNotExist("Retry-After"))
                    .andExpect(jsonPath("$.error").value("Email o contraseña incorrectos."))
                    .andExpect(jsonPath("$.status").value(401))
                    .andExpect(jsonPath("$.timestamp").isNotEmpty());
        }
    }

    @Test
    void sixthAttemptIs429EvenWithTheCorrectPassword() throws Exception {
        stubAna();
        for (int i = 0; i < 5; i++) {
            login("ana@example.com", "incorrecta", "10.0.0.3").andExpect(status().isUnauthorized());
        }
        login("ana@example.com", "demo1234", "10.0.0.3")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "900"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("Demasiados intentos fallidos. Probá de nuevo en 15 minutos."))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(jsonPath("$.token").doesNotExist());
    }

    @Test
    void unknownEmailGetsTheSame429AsAKnownOne() throws Exception {
        stubAna();
        for (int i = 0; i < 5; i++) {
            login("nadie@example.com", "x", "10.0.0.4").andExpect(status().isUnauthorized());
        }
        login("nadie@example.com", "x", "10.0.0.4")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "900"))
                .andExpect(jsonPath("$.status").value(429));
    }

    @Test
    void spoofedForwardedForHeaderCannotBypassTheLimitNorBlameAnotherClient() throws Exception {
        stubAna();
        for (int i = 0; i < 5; i++) {
            login("ana@example.com", "incorrecta", "10.0.0.5", "203.0.113." + i)
                    .andExpect(status().isUnauthorized());
        }
        login("ana@example.com", "demo1234", "10.0.0.5", "198.51.100.77").andExpect(status().isTooManyRequests());
        // the "forwarded" address was never used as a key: a real client from there is not blocked
        login("ana@example.com", "demo1234", "198.51.100.77", "10.0.0.5").andExpect(status().isOk());
    }

    @Test
    void otherIpIsNotBlocked() throws Exception {
        stubAna();
        for (int i = 0; i < 5; i++) {
            login("ana@example.com", "incorrecta", "10.0.0.6").andExpect(status().isUnauthorized());
        }
        login("ana@example.com", "demo1234", "10.0.0.7").andExpect(status().isOk());
    }

    @Test
    void validationErrorsAreNotCountedAndStay400() throws Exception {
        stubAna();
        for (int i = 0; i < 10; i++) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{not json")
                            .with(r -> {
                                r.setRemoteAddr("10.0.0.8");
                                return r;
                            }))
                    .andExpect(status().isBadRequest());
        }
        login("ana@example.com", "demo1234", "10.0.0.8").andExpect(status().isOk());
    }
}
