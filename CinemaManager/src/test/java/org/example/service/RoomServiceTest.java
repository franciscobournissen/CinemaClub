package org.example.service;

import org.example.model.CinemaRoom;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.TicketRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.example.dto.SeatDTO;
import org.example.model.SeatPosition;
import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomServiceTest {

    @Mock CinemaRoomRepository roomRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock TicketRepository ticketRepository;
    RoomService service;
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 20, 19, 0);
    final Clock clock = Clock.fixed(NOW.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

    @BeforeEach
    void echoSave() {
        service = new RoomService(roomRepository, functionRepository, ticketRepository, clock);
        lenient().when(roomRepository.save(any(CinemaRoom.class))).thenAnswer(i -> i.getArgument(0));
    }

    private CinemaRoom room(String name, int rows, int cols) {
        return new CinemaRoom(name, rows, cols);
    }

    private String badCreate(CinemaRoom r) {
        String msg = assertThrows(IllegalArgumentException.class, () -> service.createRoom(r)).getMessage();
        verify(roomRepository, never()).save(any());
        return msg;
    }

    // ---- create ----

    @Test
    void create_trimsNameAndSaves() {
        CinemaRoom saved = service.createRoom(room("  Sala VIP  ", 8, 10));
        assertEquals("Sala VIP", saved.getName());
        assertEquals(8, saved.getTotalRows());
        assertEquals(10, saved.getTotalCols());
    }

    @Test
    void create_boundariesOk() {
        assertDoesNotThrow(() -> service.createRoom(room("A", 1, 1)));
        assertDoesNotThrow(() -> service.createRoom(room("B", 30, 40)));
        assertDoesNotThrow(() -> service.createRoom(room("x".repeat(50), 5, 5)));
    }

    @Test
    void create_rowsOutOfRange() {
        assertTrue(badCreate(room("A", 0, 5)).contains("30"));
        assertTrue(badCreate(room("A", 31, 5)).contains("30"));
        assertTrue(badCreate(room("A", -1, 5)).contains("filas"));
    }

    @Test
    void create_colsOutOfRange() {
        assertTrue(badCreate(room("A", 5, 0)).contains("40"));
        assertTrue(badCreate(room("A", 5, 41)).contains("40"));
        assertTrue(badCreate(room("A", 5, -3)).contains("columnas"));
    }

    @Test
    void create_nameRequiredAndMax50() {
        assertEquals("El nombre es obligatorio.", badCreate(room(null, 5, 5)));
        assertEquals("El nombre es obligatorio.", badCreate(room("   ", 5, 5)));
        assertEquals("El nombre no puede superar los 50 caracteres.", badCreate(room("x".repeat(51), 5, 5)));
    }

    @Test
    void create_duplicateNameDifferentCaseIs409() {
        when(roomRepository.existsByNameIgnoreCase("sala 1")).thenReturn(true);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.createRoom(room("  sala 1 ", 5, 5)));
        assertEquals("Ya existe una sala con el nombre «sala 1».", e.getMessage());
        verify(roomRepository, never()).save(any());
    }

    // ---- update ----

    private CinemaRoom existing() {
        CinemaRoom r = room("Sala 1", 8, 10);
        r.setId(1L);
        return r;
    }

    @Test
    void update_unknownIdIsEmpty() {
        when(roomRepository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.updateRoom(9L, room("X", 5, 5)).isEmpty());
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_keepingOwnNameOk() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(roomRepository.existsByNameIgnoreCaseAndIdNot("SALA 1", 1L)).thenReturn(false);
        CinemaRoom r = service.updateRoom(1L, room("SALA 1", 9, 12)).orElseThrow();
        assertEquals("SALA 1", r.getName());
        assertEquals(9, r.getTotalRows());
        assertEquals(12, r.getTotalCols());
        assertEquals(1L, r.getId());
    }

    @Test
    void update_nameTakenByAnotherRoomIs409() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(roomRepository.existsByNameIgnoreCaseAndIdNot("Sala 2", 1L)).thenReturn(true);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.updateRoom(1L, room("Sala 2", 8, 10)));
        assertEquals("Ya existe una sala con el nombre «Sala 2».", e.getMessage());
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_invalidDimsIs400() {
        lenient().when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        assertThrows(IllegalArgumentException.class, () -> service.updateRoom(1L, room("A", 31, 5)));
        assertThrows(IllegalArgumentException.class, () -> service.updateRoom(1L, room("A", 5, 41)));
        assertThrows(IllegalArgumentException.class, () -> service.updateRoom(1L, room(" ", 5, 5)));
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_shrinkBelowSoldSeatsBlocked() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(ticketRepository.findMaxSoldRow(1L)).thenReturn(8);
        when(ticketRepository.findMaxSoldCol(1L)).thenReturn(10);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.updateRoom(1L, room("Sala 1", 5, 6)));
        assertEquals("No se puede reducir «Sala 1» a 5 filas x 6 columnas: hay entradas vendidas en la fila 8 y la columna 10.",
                e.getMessage());
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_shrinkOnlyRowsMentionsOnlyRows() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(ticketRepository.findMaxSoldRow(1L)).thenReturn(8);
        when(ticketRepository.findMaxSoldCol(1L)).thenReturn(4);
        String msg = assertThrows(IllegalStateException.class,
                () -> service.updateRoom(1L, room("Sala 1", 5, 10))).getMessage();
        assertEquals("No se puede reducir «Sala 1» a 5 filas x 10 columnas: hay entradas vendidas en la fila 8.", msg);
    }

    @Test
    void update_shrinkOnlyColsMentionsOnlyCols() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(ticketRepository.findMaxSoldRow(1L)).thenReturn(2);
        when(ticketRepository.findMaxSoldCol(1L)).thenReturn(10);
        String msg = assertThrows(IllegalStateException.class,
                () -> service.updateRoom(1L, room("Sala 1", 8, 6))).getMessage();
        assertEquals("No se puede reducir «Sala 1» a 8 filas x 6 columnas: hay entradas vendidas en la columna 10.", msg);
    }

    @Test
    void update_shrinkFittingSoldSeatsExactlyAllowed() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(ticketRepository.findMaxSoldRow(1L)).thenReturn(5);
        when(ticketRepository.findMaxSoldCol(1L)).thenReturn(6);
        CinemaRoom r = service.updateRoom(1L, room("Sala 1", 5, 6)).orElseThrow();
        assertEquals(5, r.getTotalRows());
        assertEquals(6, r.getTotalCols());
    }

    @Test
    void update_shrinkWithNoTicketsAllowed() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(ticketRepository.findMaxSoldRow(1L)).thenReturn(null);
        when(ticketRepository.findMaxSoldCol(1L)).thenReturn(null);
        assertDoesNotThrow(() -> service.updateRoom(1L, room("Sala 1", 1, 1)));
    }

    @Test
    void update_growingWithSoldSeatsAllowed() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        lenient().when(ticketRepository.findMaxSoldRow(1L)).thenReturn(8);
        lenient().when(ticketRepository.findMaxSoldCol(1L)).thenReturn(10);
        CinemaRoom r = service.updateRoom(1L, room("Renombrada", 30, 40)).orElseThrow();
        assertEquals("Renombrada", r.getName());
        assertEquals(30, r.getTotalRows());
    }

    // ---- delete ----

    private ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> captureLog() {
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(RoomService.class)).addAppender(appender);
        return appender;
    }

    @Test
    void delete_unknownIsEmptyAndDeletesNothing() {
        when(roomRepository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.deleteRoom(9L, 7L).isEmpty());
        verify(roomRepository, never()).deleteById(any());
        verify(ticketRepository, never()).deleteByRoomId(any());
        verify(functionRepository, never()).deleteByRoomId(any());
    }

    @Test
    void delete_withFunctionsAndTicketsCascadesInOrderAndReturnsRoom() {
        CinemaRoom r = existing();
        when(roomRepository.findById(1L)).thenReturn(Optional.of(r));
        when(ticketRepository.deleteByRoomId(1L)).thenReturn(12);
        when(functionRepository.deleteByRoomId(1L)).thenReturn(3);
        assertSame(r, service.deleteRoom(1L, 7L).orElseThrow());
        var order = inOrder(ticketRepository, functionRepository, roomRepository);
        order.verify(ticketRepository).deleteByRoomId(1L);
        order.verify(functionRepository).deleteByRoomId(1L);
        order.verify(roomRepository).deleteById(1L);
    }

    @Test
    void delete_withoutFunctionsDeletes() {
        CinemaRoom r = existing();
        when(roomRepository.findById(1L)).thenReturn(Optional.of(r));
        assertSame(r, service.deleteRoom(1L, 7L).orElseThrow());
        verify(roomRepository).deleteById(1L);
    }

    @Test
    void delete_failureWhileDeletingFunctionsPropagatesAndRoomIsNotDeleted() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.deleteByRoomId(1L)).thenThrow(new IllegalStateException("boom"));
        assertThrows(IllegalStateException.class, () -> service.deleteRoom(1L, 7L));
        verify(roomRepository, never()).deleteById(any());
    }

    @Test
    void delete_isTransactionalSoAFailureRollsEverythingBack() throws Exception {
        assertNotNull(RoomService.class.getMethod("deleteRoom", Long.class, Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class));
        assertTrue(RoomService.class.getMethod("getDeleteImpact", Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class).readOnly());
    }

    @Test
    void delete_writesAuditLineWithActorNameAndCounts() {
        var appender = captureLog();
        try {
            when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
            when(ticketRepository.deleteByRoomId(1L)).thenReturn(12);
            when(functionRepository.deleteByRoomId(1L)).thenReturn(3);
            service.deleteRoom(1L, 7L);
            assertEquals(1, appender.list.size());
            assertEquals(ch.qos.logback.classic.Level.INFO, appender.list.get(0).getLevel());
            assertEquals("Admin 7 eliminó la sala 1 («Sala 1»): se eliminaron 3 funciones y 12 entradas vendidas",
                    appender.list.get(0).getFormattedMessage());
        } finally {
            ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(RoomService.class)).detachAppender(appender);
        }
    }

    // ---- delete impact ----

    @Test
    void impact_unknownIsEmpty() {
        when(roomRepository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.getDeleteImpact(9L).isEmpty());
    }

    @Test
    void impact_combinesCountsAndUsesClockNowWithoutDeleting() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.countFunctionsByRoomId(1L, NOW)).thenReturn(new org.example.dto.TotalAndUpcoming(4, 1));
        when(ticketRepository.countTicketsByRoomId(1L, NOW)).thenReturn(new org.example.dto.TotalAndUpcoming(9, 2));
        assertEquals(new org.example.dto.RoomImpactDTO(4, 1, 9, 2), service.getDeleteImpact(1L).orElseThrow());
        verify(roomRepository, never()).deleteById(any());
        verify(ticketRepository, never()).deleteByRoomId(any());
        verify(functionRepository, never()).deleteByRoomId(any());
    }

    @Test
    void impact_zeroCases() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.countFunctionsByRoomId(1L, NOW)).thenReturn(new org.example.dto.TotalAndUpcoming(0, 0));
        when(ticketRepository.countTicketsByRoomId(1L, NOW)).thenReturn(new org.example.dto.TotalAndUpcoming(0, 0));
        assertEquals(new org.example.dto.RoomImpactDTO(0, 0, 0, 0), service.getDeleteImpact(1L).orElseThrow());
    }

    // ---- disabled seats ----

    private CinemaRoom withSeats(String name, int rows, int cols, SeatPosition... seats) {
        CinemaRoom r = room(name, rows, cols);
        r.setDisabledSeats(new LinkedHashSet<>(Arrays.asList(seats)));
        return r;
    }

    private static SeatPosition sp(int r, int c) { return new SeatPosition(r, c); }

    private CinemaRoom existingWithDisabled() {
        CinemaRoom r = existing();
        r.setDisabledSeats(new HashSet<>(Set.of(sp(1, 1), sp(8, 10))));
        return r;
    }

    @Test
    void create_withDisabledSeats() {
        CinemaRoom saved = service.createRoom(withSeats("A", 5, 5, sp(1, 1), sp(5, 5)));
        assertEquals(Set.of(sp(1, 1), sp(5, 5)), saved.getDisabledSeats());
        assertEquals(23, saved.getCapacity());
        assertTrue(saved.isSeatDisabled(1, 1));
        assertFalse(saved.isSeatDisabled(2, 2));
    }

    @Test
    void create_absentSeatsMeansNone() {
        CinemaRoom saved = service.createRoom(room("A", 5, 5));
        assertTrue(saved.getDisabledSeats().isEmpty());
        assertEquals(25, saved.getCapacity());
    }

    @Test
    void create_outOfRangeSeatIs400() {
        assertEquals("La butaca Fila 6 Columna 1 no existe en la sala (5 filas x 5 columnas).",
                badCreate(withSeats("A", 5, 5, sp(6, 1))));
        assertEquals("La butaca Fila 1 Columna 0 no existe en la sala (5 filas x 5 columnas).",
                badCreate(withSeats("A", 5, 5, sp(1, 0))));
    }

    @Test
    void create_nullSeatElementIs400() {
        CinemaRoom r = room("A", 5, 5);
        Set<SeatPosition> set = new HashSet<>();
        set.add(null);
        r.setDisabledSeats(set);
        assertEquals("Las butacas inhabilitadas no pueden contener elementos vacíos.", badCreate(r));
    }

    @Test
    void create_duplicatesCollapse() {
        CinemaRoom r = room("A", 5, 5);
        r.replaceDisabledSeats(new HashSet<>(Set.of(sp(1, 1))));
        assertEquals(1, service.createRoom(r).getDisabledSeats().size());
    }

    @Test
    void update_absentKeepsDisabledSeats() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existingWithDisabled()));
        CinemaRoom r = service.updateRoom(1L, room("Sala 1", 8, 10)).orElseThrow();
        assertEquals(Set.of(sp(1, 1), sp(8, 10)), r.getDisabledSeats());
    }

    @Test
    void update_emptyListClears() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existingWithDisabled()));
        CinemaRoom r = service.updateRoom(1L, withSeats("Sala 1", 8, 10)).orElseThrow();
        assertTrue(r.getDisabledSeats().isEmpty());
    }

    @Test
    void update_listReplaces() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existingWithDisabled()));
        CinemaRoom r = service.updateRoom(1L, withSeats("Sala 1", 8, 10, sp(2, 2))).orElseThrow();
        assertEquals(Set.of(sp(2, 2)), r.getDisabledSeats());
    }

    @Test
    void update_outOfRangeSeatInBodyIs400AndNothingSaved() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existingWithDisabled()));
        String msg = assertThrows(IllegalArgumentException.class,
                () -> service.updateRoom(1L, withSeats("Sala 1", 8, 10, sp(9, 1)))).getMessage();
        assertEquals("La butaca Fila 9 Columna 1 no existe en la sala (8 filas x 10 columnas).", msg);
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_nullSeatElementIs400() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        CinemaRoom in = room("Sala 1", 8, 10);
        Set<SeatPosition> set = new HashSet<>();
        set.add(null);
        in.setDisabledSeats(set);
        assertThrows(IllegalArgumentException.class, () -> service.updateRoom(1L, in));
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_shrinkWithAbsentFieldPrunesOutOfRange() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existingWithDisabled()));
        lenient().when(ticketRepository.findMaxSoldRow(1L)).thenReturn(null);
        lenient().when(ticketRepository.findMaxSoldCol(1L)).thenReturn(null);
        CinemaRoom r = service.updateRoom(1L, room("Sala 1", 5, 5)).orElseThrow();
        assertEquals(Set.of(sp(1, 1)), r.getDisabledSeats());
    }

    private void futureSold(SeatDTO... seats) {
        when(ticketRepository.findSoldSeatsForFutureFunctions(1L, NOW)).thenReturn(Arrays.asList(seats));
    }

    @Test
    void update_cannotDisableSeatWithFutureTicket_singular() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        futureSold(new SeatDTO(3, 4));
        String msg = assertThrows(IllegalStateException.class,
                () -> service.updateRoom(1L, withSeats("Sala 1", 8, 10, sp(3, 4), sp(1, 1)))).getMessage();
        assertEquals("No se puede inhabilitar la butaca Fila 3 Columna 4: tiene entradas vendidas para funciones futuras.", msg);
        verify(roomRepository, never()).save(any());
    }

    @Test
    void update_cannotDisableSeatsWithFutureTickets_pluralCapsAtFive() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        futureSold(new SeatDTO(1, 1), new SeatDTO(1, 2), new SeatDTO(1, 3), new SeatDTO(1, 4),
                new SeatDTO(1, 5), new SeatDTO(1, 6), new SeatDTO(1, 7));
        String msg = assertThrows(IllegalStateException.class, () -> service.updateRoom(1L,
                withSeats("Sala 1", 8, 10, sp(1, 7), sp(1, 6), sp(1, 5), sp(1, 4), sp(1, 3), sp(1, 2), sp(1, 1)))).getMessage();
        assertEquals("No se puede inhabilitar las butacas Fila 1 Columna 1, Fila 1 Columna 2, Fila 1 Columna 3, "
                + "Fila 1 Columna 4, Fila 1 Columna 5 y 2 más: tienen entradas vendidas para funciones futuras.", msg);
    }

    @Test
    void update_twoSeatsUseYList() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        futureSold(new SeatDTO(3, 4), new SeatDTO(3, 5));
        String msg = assertThrows(IllegalStateException.class, () -> service.updateRoom(1L,
                withSeats("Sala 1", 8, 10, sp(3, 5), sp(3, 4)))).getMessage();
        assertEquals("No se puede inhabilitar las butacas Fila 3 Columna 4 y Fila 3 Columna 5: tienen entradas vendidas para funciones futuras.", msg);
    }

    @Test
    void update_canDisableSeatWithOnlyPastTickets() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        futureSold(new SeatDTO(5, 5));
        CinemaRoom r = service.updateRoom(1L, withSeats("Sala 1", 8, 10, sp(3, 4))).orElseThrow();
        assertEquals(Set.of(sp(3, 4)), r.getDisabledSeats());
    }

    @Test
    void create_neverQueriesTickets() {
        service.createRoom(withSeats("A", 5, 5, sp(1, 1)));
        verifyNoInteractions(ticketRepository);
    }
}
