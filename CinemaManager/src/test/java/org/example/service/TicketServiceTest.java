package org.example.service;

import org.example.model.*;
import org.example.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.*;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TicketServiceTest {

    @Mock TicketRepository ticketRepository;
    @Mock UserRepository userRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock CinemaRoomRepository roomRepository;

    TicketService service;
    User user = new User("Ana", "ana@example.com", "h");
    CinemaFunction function;
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 20, 19, 0);
    final Clock clock = Clock.fixed(NOW.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

    @BeforeEach
    void setUp() {
        service = new TicketService(ticketRepository, userRepository, functionRepository, roomRepository, clock);
        CinemaRoom room = new CinemaRoom("Sala A", 10, 8);
        function = new CinemaFunction(new Movie("Dune", 166, "SciFi", "+13"), room, NOW.plusHours(1), 100);
    }

    private void lookupsOk() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
    }

    @Test
    void buysFreeSeat() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        Ticket t = service.buyTicket(1L, 2L, 3, 4);
        assertEquals(3, t.getRowNumber());
        assertEquals(4, t.getColNumber());
        assertSame(user, t.getUser());
    }

    @Test
    void occupiedSeatIsConflict() {
        when(ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(2L, 3, 4)).thenReturn(true);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void raceOnUniqueConstraintIsTranslatedToSeatMessage() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenThrow(new DataIntegrityViolationException("uk"));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función.", ex.getMessage());
    }

    @Test
    void unknownUserAndFunctionKeepMessages() {
        when(userRepository.findById(1L)).thenReturn(Optional.empty());
        assertEquals("Usuario no encontrado",
                assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4)).getMessage());

        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.empty());
        assertEquals("Función no encontrada",
                assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4)).getMessage());
    }

    private void assertOutOfRange(int row, int col) {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> service.buyTicket(1L, 2L, row, col));
        assertEquals("El asiento Fila " + row + " Columna " + col + " no existe en Sala A (10 filas x 8 columnas).",
                ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test void rowZeroRejected() { lookupsOk(); assertOutOfRange(0, 1); }
    @Test void rowAboveTotalRejected() { lookupsOk(); assertOutOfRange(11, 1); }
    @Test void colZeroRejected() { lookupsOk(); assertOutOfRange(1, 0); }
    @Test void colAboveTotalRejected() { lookupsOk(); assertOutOfRange(1, 9); }

    @Test
    void boundaryValuesAccepted() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        assertEquals(10, service.buyTicket(1L, 2L, 10, 8).getRowNumber());
        assertEquals(1, service.buyTicket(1L, 2L, 1, 1).getColNumber());
    }

    private void startAt(LocalDateTime start) {
        function.setStartTime(start);
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
    }

    @Test
    void startedFunctionIsBlocked() {
        startAt(NOW.minusHours(1));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (20/12 18:00); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void exactlyAtStartTimeIsBlocked() {
        startAt(NOW);
        function.setStartTime(NOW);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (20/12 19:00); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void oneMinuteBeforeStartIsAllowed() {
        lookupsOk();
        function.setStartTime(NOW.plusMinutes(1));
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        assertEquals(3, service.buyTicket(1L, 2L, 3, 4).getRowNumber());
    }

    @Test
    void farPastFunctionIsBlocked() {
        startAt(LocalDateTime.of(2020, 1, 5, 9, 5));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (05/01 09:05); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void startedMessageWinsOverOccupiedSeat() {
        startAt(NOW.minusHours(2));
        lenient().when(ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(2L, 3, 4)).thenReturn(true);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertTrue(ex.getMessage().startsWith("La función de «Dune» ya comenzó (20/12 17:00)"));
        verify(ticketRepository, never()).saveAndFlush(any());
    }
}
