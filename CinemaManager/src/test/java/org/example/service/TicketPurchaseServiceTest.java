package org.example.service;

import org.example.dto.PurchaseResponseDTO;
import org.example.dto.SeatDTO;
import org.example.model.*;
import org.example.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TicketPurchaseServiceTest {

    @Mock TicketRepository ticketRepository;
    @Mock UserRepository userRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock PlatformTransactionManager txManager;

    TicketPurchaseService service;
    User user = new User("Ana", "ana@example.com", "h");
    CinemaFunction function;
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 20, 19, 0);
    final Clock clock = Clock.fixed(NOW.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

    @BeforeEach
    void setUp() {
        service = new TicketPurchaseService(ticketRepository, userRepository, functionRepository, clock, txManager);
        CinemaRoom room = new CinemaRoom("Sala A", 10, 8);
        function = new CinemaFunction(new Movie("Dune", 166, "SciFi", "+13"), room, NOW.plusHours(1), 100);
    }

    private static List<SeatDTO> seats(int... rc) {
        List<SeatDTO> l = new ArrayList<>();
        for (int i = 0; i < rc.length; i += 2) l.add(new SeatDTO(rc[i], rc[i + 1]));
        return l;
    }

    private void lookupsOk() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
    }

    private void saveAssignsIds() {
        AtomicLong ids = new AtomicLong(10);
        when(ticketRepository.saveAllAndFlush(any())).thenAnswer(i -> {
            List<Ticket> l = new ArrayList<>(i.<Iterable<Ticket>>getArgument(0) instanceof List<Ticket> x ? x : List.of());
            l.forEach(t -> t.setId(ids.incrementAndGet()));
            return l;
        });
    }

    private void assertNothingSaved() {
        verify(ticketRepository, never()).saveAllAndFlush(any());
        verify(ticketRepository, never()).saveAll(any());
        verify(ticketRepository, never()).save(any());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    private <T extends RuntimeException> T fails(Class<T> type, String msg, List<SeatDTO> seats) {
        T ex = assertThrows(type, () -> service.buyMany(1L, 2L, seats));
        assertEquals(msg, ex.getMessage());
        assertNothingSaved();
        return ex;
    }

    @Test
    void nullOrEmptySeatsIs400() {
        fails(IllegalArgumentException.class, "Elegí al menos un asiento.", null);
        fails(IllegalArgumentException.class, "Elegí al menos un asiento.", List.of());
        verifyNoInteractions(userRepository, functionRepository);
    }

    @Test
    void duplicatedSeatsIs400BeforeAnyLookup() {
        fails(IllegalArgumentException.class, "Hay asientos repetidos en la selección.", seats(1, 1, 2, 2, 1, 1));
        verifyNoInteractions(userRepository, functionRepository);
    }

    @Test
    void startedFunctionIs409WithSingleBuyText() {
        function.setStartTime(NOW);
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
        fails(IllegalStateException.class,
                "La función de «Dune» ya comenzó (20/12 19:00); no se pueden comprar entradas.", seats(1, 1));
        verify(ticketRepository, never()).findOccupiedSeats(any());
    }

    @Test
    void startedFunctionWinsOverMissingUser() {
        function.setStartTime(NOW.minusHours(2));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
        fails(IllegalStateException.class,
                "La función de «Dune» ya comenzó (20/12 17:00); no se pueden comprar entradas.", seats(1, 1));
    }

    @Test
    void unknownUserIs400() {
        when(userRepository.findById(1L)).thenReturn(Optional.empty());
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
        fails(IllegalArgumentException.class, "Usuario no encontrado", seats(1, 1));
    }

    @Test
    void unknownFunctionIs400() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.empty());
        fails(IllegalArgumentException.class, "Función no encontrada", seats(1, 1));
    }

    @Test
    void unknownUserIsReportedBeforeUnknownFunction() {
        when(userRepository.findById(1L)).thenReturn(Optional.empty());
        when(functionRepository.findById(2L)).thenReturn(Optional.empty());
        fails(IllegalArgumentException.class, "Usuario no encontrado", seats(1, 1));
    }

    @Test
    void seatOutsideBoundsIs400WithSingleBuyText() {
        lookupsOk();
        fails(IllegalArgumentException.class,
                "El asiento Fila 11 Columna 1 no existe en Sala A (10 filas x 8 columnas).", seats(1, 1, 11, 1));
    }

    @Test
    void zeroAndColumnOutOfBoundsAreRejected() {
        lookupsOk();
        fails(IllegalArgumentException.class,
                "El asiento Fila 0 Columna 3 no existe en Sala A (10 filas x 8 columnas).", seats(0, 3));
        fails(IllegalArgumentException.class,
                "El asiento Fila 2 Columna 9 no existe en Sala A (10 filas x 8 columnas).", seats(2, 9));
    }

    @Test
    void disabledSeatIs400() {
        function.getRoom().setDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new SeatPosition(3, 4))));
        lookupsOk();
        fails(IllegalArgumentException.class, "La butaca Fila 3 Columna 4 está fuera de servicio.", seats(1, 1, 3, 4));
    }

    @Test
    void firstOffendingSeatInRequestOrderIsReported() {
        function.getRoom().setDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new SeatPosition(3, 4))));
        lookupsOk();
        fails(IllegalArgumentException.class, "La butaca Fila 3 Columna 4 está fuera de servicio.", seats(3, 4, 99, 1));
        fails(IllegalArgumentException.class,
                "El asiento Fila 99 Columna 1 no existe en Sala A (10 filas x 8 columnas).", seats(99, 1, 3, 4));
    }

    @Test
    void oneOccupiedSeatIs409WithSingleSeatText() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(seats(5, 5, 9, 9));
        fails(IllegalStateException.class,
                "¡Bloqueado! El asiento Fila 5 Columna 5 ya está ocupado para esta función.", seats(1, 1, 5, 5));
        verify(ticketRepository, times(1)).findOccupiedSeats(2L);
    }

    @Test
    void severalOccupiedSeatsAreListedOrderedByRowCol() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(seats(2, 1, 2, 7, 6, 2));
        fails(IllegalStateException.class,
                "¡Bloqueado! Los asientos Fila 2 Columna 1, Fila 6 Columna 2 ya están ocupados para esta función.",
                seats(6, 2, 4, 4, 2, 1));
    }

    @Test
    void successReturnsOrderedTicketsWithSnapshotPriceAndTotal() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        saveAssignsIds();

        PurchaseResponseDTO r = service.buyMany(1L, 2L, seats(5, 2, 1, 8, 5, 1));

        assertEquals(3, r.tickets().size());
        assertEquals(300, r.totalPaid());
        assertEquals(List.of(1, 5, 5), r.tickets().stream().map(t -> t.rowNumber()).toList());
        assertEquals(List.of(8, 1, 2), r.tickets().stream().map(t -> t.colNumber()).toList());
        assertTrue(r.tickets().stream().allMatch(t -> t.pricePaid() == 100 && t.ticketId() != null));
        assertEquals(3, r.tickets().stream().map(t -> t.ticketId()).distinct().count());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Ticket>> captor = ArgumentCaptor.forClass(List.class);
        verify(ticketRepository, times(1)).saveAllAndFlush(captor.capture());
        assertEquals(3, captor.getValue().size());
        captor.getValue().forEach(t -> {
            assertSame(user, t.getUser());
            assertSame(function, t.getFunction());
            assertEquals(100, t.getPricePaid());
        });
        verify(txManager).commit(any());
        verify(txManager, never()).rollback(any());
    }

    @Test
    void snapshotPriceDoesNotFollowLaterPriceChanges() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        saveAssignsIds();
        PurchaseResponseDTO r = service.buyMany(1L, 2L, seats(1, 1));
        function.setPrice(9999);
        assertEquals(100, r.tickets().get(0).pricePaid());
        assertEquals(100, r.totalPaid());
    }

    @Test
    void validationFailureRollsBackAndNeverCommits() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(seats(1, 1));
        fails(IllegalStateException.class,
                "¡Bloqueado! El asiento Fila 1 Columna 1 ya está ocupado para esta función.", seats(1, 1, 2, 2));
        verify(txManager).rollback(any());
        verify(txManager, never()).commit(any());
    }

    @Test
    void raceOnUniqueConstraintIs409AndRollsBack() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        when(ticketRepository.saveAllAndFlush(any())).thenThrow(new DataIntegrityViolationException("uk"));
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> service.buyMany(1L, 2L, seats(1, 1, 1, 2)));
        assertEquals("¡Bloqueado! Alguno de los asientos elegidos acaba de ser ocupado por otra persona. "
                + "Actualizá el mapa y elegí de nuevo.", ex.getMessage());
        verify(txManager).rollback(any());
        verify(txManager, never()).commit(any());
    }

    @Test
    void raceReReadsHappenAfterRollback() {
        lookupsOk();
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        when(ticketRepository.saveAllAndFlush(any())).thenThrow(new DataIntegrityViolationException("uk"));
        assertThrows(IllegalStateException.class, () -> service.buyMany(1L, 2L, seats(1, 1)));
        var order = inOrder(txManager, functionRepository, userRepository);
        order.verify(txManager).rollback(any());
        order.verify(functionRepository).findById(2L);
        order.verify(userRepository).findById(1L);
    }

    @Test
    void raceWithDeletedFunctionIs400() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function), Optional.of(function), Optional.empty());
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        when(ticketRepository.saveAllAndFlush(any())).thenThrow(new DataIntegrityViolationException("fk"));
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> service.buyMany(1L, 2L, seats(1, 1)));
        assertEquals("Función no encontrada", ex.getMessage());
    }

    @Test
    void raceWithDeletedUserIs400() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user), Optional.empty());
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
        when(ticketRepository.findOccupiedSeats(2L)).thenReturn(List.of());
        when(ticketRepository.saveAllAndFlush(any())).thenThrow(new DataIntegrityViolationException("fk"));
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> service.buyMany(1L, 2L, seats(1, 1)));
        assertEquals("Usuario no encontrado", ex.getMessage());
    }
}
