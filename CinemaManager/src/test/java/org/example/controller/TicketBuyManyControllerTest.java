package org.example.controller;

import org.example.config.SecurityConfig;
import org.example.dto.PurchaseResponseDTO;
import org.example.dto.PurchasedSeatDTO;
import org.example.dto.SeatDTO;
import org.example.exception.GlobalExceptionHandler;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.security.JwtAuthFilter;
import org.example.security.JwtService;
import org.example.service.TicketPurchaseService;
import org.example.service.TicketService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = TicketController.class)
@Import({SecurityConfig.class, JwtService.class, JwtAuthFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "app.jwt.secret=test-secret-test-secret-test-secret-123456",
        "app.jwt.expiration-minutes=60"})
class TicketBuyManyControllerTest {

    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;

    @MockBean UserRepository userRepository;
    @MockBean TicketService ticketService;
    @MockBean TicketPurchaseService purchaseService;

    private static final String BODY =
            "{\"userId\":2,\"functionId\":5,\"seats\":[{\"rowNumber\":3,\"colNumber\":4},{\"rowNumber\":1,\"colNumber\":2}]}";

    private String bearer(long id, Role role) {
        User u = new User("U" + id, "u" + id + "@example.com", "hash");
        u.setId(id);
        u.setRole(role);
        when(userRepository.findById(id)).thenReturn(Optional.of(u));
        return "Bearer " + jwt.generateToken(u);
    }

    @Test
    void anonymousIs401AndNothingIsPurchased() throws Exception {
        mvc.perform(post("/api/tickets/buy-many").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(purchaseService);
    }

    @Test
    void clientForAnotherUserIs403WithNoBody() throws Exception {
        mvc.perform(post("/api/tickets/buy-many").header("Authorization", bearer(3, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(content().string(""));
        verifyNoInteractions(purchaseService);
    }

    @Test
    void ownerGets200WithResponseShapeAndServiceReceivesMappedSeats() throws Exception {
        when(purchaseService.buyMany(eq(2L), eq(5L), any())).thenReturn(new PurchaseResponseDTO(
                List.of(new PurchasedSeatDTO(11L, 1, 2, 100), new PurchasedSeatDTO(12L, 3, 4, 100)), 200));
        mvc.perform(post("/api/tickets/buy-many").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tickets.length()").value(2))
                .andExpect(jsonPath("$.tickets[0].ticketId").value(11))
                .andExpect(jsonPath("$.tickets[0].rowNumber").value(1))
                .andExpect(jsonPath("$.tickets[0].colNumber").value(2))
                .andExpect(jsonPath("$.tickets[0].pricePaid").value(100))
                .andExpect(jsonPath("$.tickets[1].ticketId").value(12))
                .andExpect(jsonPath("$.totalPaid").value(200));
        verify(purchaseService).buyMany(2L, 5L, List.of(new SeatDTO(3, 4), new SeatDTO(1, 2)));
    }

    @Test
    void adminCanBuyForAnyUser() throws Exception {
        when(purchaseService.buyMany(eq(2L), eq(5L), any())).thenReturn(new PurchaseResponseDTO(List.of(), 0));
        mvc.perform(post("/api/tickets/buy-many").header("Authorization", bearer(1, Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPaid").value(0));
    }

    @Test
    void missingSeatsIsPassedAsNullToTheService() throws Exception {
        when(purchaseService.buyMany(2L, 5L, null)).thenThrow(new IllegalArgumentException("Elegí al menos un asiento."));
        mvc.perform(post("/api/tickets/buy-many").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":2,\"functionId\":5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Elegí al menos un asiento."))
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void serviceConflictFlowsThroughHandlerWithErrorShape() throws Exception {
        when(purchaseService.buyMany(eq(2L), eq(5L), any())).thenThrow(new IllegalStateException(
                "¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función."));
        mvc.perform(post("/api/tickets/buy-many").header("Authorization", bearer(2, Role.CLIENT))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función."))
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.timestamp").exists());
    }
}
