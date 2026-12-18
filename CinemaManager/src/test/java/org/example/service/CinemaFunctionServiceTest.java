package org.example.service;

import org.example.dto.SeatDTO;
import org.example.dto.FunctionCheckRequest;
import org.example.dto.FunctionCheckResponse;
import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.model.Movie;
import java.time.LocalDateTime;
import org.example.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.example.dto.FunctionUpdateRequest;
import java.time.Clock;
import java.time.ZoneId;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CinemaFunctionServiceTest {

    @Mock CinemaFunctionRepository functionRepository;
    @Mock MovieRepository movieRepository;
    @Mock CinemaRoomRepository roomRepository;
    @Mock TicketRepository ticketRepository;
    final LocalDateTime now = LocalDateTime.now().withNano(0);
    @Spy Clock clock = Clock.fixed(now.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());
    @InjectMocks CinemaFunctionService service;

    @Test
    void occupiedSeatsReturnedInRepositoryOrder() {
        List<SeatDTO> seats = List.of(new SeatDTO(1, 2), new SeatDTO(5, 5));
        when(functionRepository.findById(1L)).thenReturn(Optional.of(new CinemaFunction()));
        when(ticketRepository.findOccupiedSeats(1L)).thenReturn(seats);
        assertEquals(seats, service.getOccupiedSeats(1L));
    }

    @Test
    void unknownFunction() {
        when(functionRepository.findById(9L)).thenReturn(Optional.empty());
        assertEquals("Función no encontrada",
                assertThrows(IllegalArgumentException.class, () -> service.getOccupiedSeats(9L)).getMessage());
    }

    // ---- validation / create / check / delete ----

    private final LocalDateTime base = LocalDateTime.now().plusDays(10).withHour(18).withMinute(0).withSecond(0).withNano(0);

    private Movie movie(long id, String title, int len) {
        Movie m = new Movie(title, len, "d", "ATP");
        m.setId(id);
        return m;
    }

    private CinemaRoom room(long id, String name) {
        CinemaRoom r = new CinemaRoom(name, 10, 10);
        r.setId(id);
        return r;
    }

    private void stubMovieRoom(Movie m, CinemaRoom r) {
        lenient().when(movieRepository.findById(m.getId())).thenReturn(Optional.of(m));
        lenient().when(roomRepository.findById(r.getId())).thenReturn(Optional.of(r));
    }

    private CinemaFunction existing(Movie m, CinemaRoom r, LocalDateTime start) {
        return new CinemaFunction(m, r, start, 100);
    }

    private CinemaRoom fullyDisabledRoom() {
        CinemaRoom z = new CinemaRoom("Sala Z", 1, 2);
        z.setId(1L);
        z.setDisabledSeats(new java.util.HashSet<>(List.of(new org.example.model.SeatPosition(1, 1), new org.example.model.SeatPosition(1, 2))));
        return z;
    }

    private static final String ZERO_MSG = "La sala «Sala Z» no tiene butacas habilitadas.";

    @Test
    void checkCreateEditRejectZeroCapacityRoom() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom z = fullyDisabledRoom();
        stubMovieRoom(dune, z);
        lenient().when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of());
        assertEquals(List.of(ZERO_MSG), service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100)).errors());
        assertEquals(ZERO_MSG, isEx(IllegalArgumentException.class, () -> service.createFunction(1L, 1L, new CinemaFunction(null, null, base, 100))));
        verify(functionRepository, never()).save(any());
        stubEditable(5, dune, z, base, 0);
        assertEquals(ZERO_MSG, isEx(IllegalArgumentException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 100))));
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100, 5L)).errors().contains(ZERO_MSG));
    }

    @Test
    void priceOnlyEditWithTicketsIgnoresZeroCapacityRule() {
        Movie dune = movie(1, "Dune", 120);
        stubEditable(5, dune, fullyDisabledRoom(), base, 3);
        assertEquals(250, service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 250)).orElseThrow().getPrice());
    }

    @Test
    void roomWithSomeEnabledSeatsIsUnaffected() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom r = fullyDisabledRoom();
        r.setTotalCols(3);
        stubMovieRoom(dune, r);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of());
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100)).errors().isEmpty());
    }

    @Test
    void checkValidSlotHasNoErrorsAndEndTimeExcludesBuffer() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of());
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100));
        assertTrue(r.errors().isEmpty());
        assertEquals(base.plusMinutes(120), r.endTime());
        verify(functionRepository, never()).save(any());
    }

    @Test
    void checkUnknownMovieAndRoom() {
        when(movieRepository.findById(7L)).thenReturn(Optional.empty());
        assertEquals("Película no encontrada con ID: 7", assertThrows(IllegalArgumentException.class,
                () -> service.checkFunction(new FunctionCheckRequest(7L, 1L, base, 100))).getMessage());
        Movie dune = movie(1, "Dune", 120);
        when(movieRepository.findById(1L)).thenReturn(Optional.of(dune));
        when(roomRepository.findById(8L)).thenReturn(Optional.empty());
        assertEquals("Sala no encontrada con ID: 8", assertThrows(IllegalArgumentException.class,
                () -> service.checkFunction(new FunctionCheckRequest(1L, 8L, base, 100))).getMessage());
    }

    @Test
    void checkReportsAllErrorsTogether() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        LocalDateTime past = LocalDateTime.now().minusDays(1);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(existing(dune, a, past)));
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, past, 0));
        assertTrue(r.errors().contains("La función debe empezar en el futuro."));
        assertTrue(r.errors().contains("El precio debe ser mayor a 0."));
        assertEquals(3, r.errors().size());
    }

    @Test
    void checkNullStartTime() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, null, 100));
        assertEquals(List.of("La fecha y hora de inicio es obligatoria."), r.errors());
        assertNull(r.endTime());
    }

    @Test
    void overlapMessageNamesConflictWithBufferEnd() {
        Movie gl = movie(2, "Gladiator II", 135);
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A - IMAX");
        stubMovieRoom(dune, a);
        // existing 18:00 + 135 + 15 = 20:30
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(existing(gl, a, base)));
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, base.plusMinutes(60), 100));
        assertEquals(List.of("La sala «Sala A - IMAX» está ocupada por «Gladiator II» de 18:00 a 20:30 (incluye 15 min de limpieza)."),
                r.errors());
    }

    @Test
    void backToBackWithBufferIsAllowedOneMinuteLessConflicts() {
        Movie gl = movie(2, "Gladiator II", 135);
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(existing(gl, a, base)));
        LocalDateTime free = base.plusMinutes(135 + CinemaFunctionService.CLEANING_BUFFER_MIN);
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 1L, free, 100)).errors().isEmpty());
        assertEquals(1, service.checkFunction(new FunctionCheckRequest(1L, 1L, free.minusMinutes(1), 100)).errors().size());
    }

    @Test
    void newFunctionEndingIntoExistingStartConflictsUnlessBufferFits() {
        Movie gl = movie(2, "Gladiator II", 135);
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(existing(gl, a, base)));
        // new ends (incl buffer) exactly at existing start -> ok
        LocalDateTime ok = base.minusMinutes(120 + 15);
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 1L, ok, 100)).errors().isEmpty());
        assertEquals(1, service.checkFunction(new FunctionCheckRequest(1L, 1L, ok.plusMinutes(1), 100)).errors().size());
    }

    @Test
    void differentRoomsNeverConflict() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        CinemaRoom b = room(2, "Sala B");
        stubMovieRoom(dune, b);
        when(functionRepository.findOverlapCandidates(eq(2L), any(), any())).thenReturn(List.of());
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 2L, base, 100)).errors().isEmpty());
        verify(functionRepository, never()).findOverlapCandidates(eq(1L), any(), any());
    }

    @Test
    void queriesRepositoryWithBoundedWindow() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(movieRepository.findMaxLengthMin()).thenReturn(180);
        when(functionRepository.findOverlapCandidates(any(), any(), any())).thenReturn(List.of());
        service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100));
        verify(functionRepository).findOverlapCandidates(1L,
                base.minusMinutes(180 + CinemaFunctionService.CLEANING_BUFFER_MIN),
                base.plusMinutes(120 + CinemaFunctionService.CLEANING_BUFFER_MIN));
    }

    @Test
    void longMovieStartedHoursEarlierWithinMaxLengthStillConflicts() {
        Movie epic = movie(3, "Epic", 180);
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(movieRepository.findMaxLengthMin()).thenReturn(180);
        LocalDateTime earlier = base.minusMinutes(170); // ends base+25
        LocalDateTime earliest = base.minusMinutes(195);
        assertTrue(earlier.isAfter(earliest));
        when(functionRepository.findOverlapCandidates(1L, earliest, base.plusMinutes(135)))
                .thenReturn(List.of(existing(epic, a, earlier)));
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100));
        assertEquals(1, r.errors().size());
        assertTrue(r.errors().get(0).contains("«Epic»"));
    }

    @Test
    void windowHelperIsStartMinusMaxLengthAndBuffer() {
        assertEquals(base.minusMinutes(195), CinemaFunctionService.earliestCandidateStart(base, 180));
        assertEquals(base.minusMinutes(15), CinemaFunctionService.earliestCandidateStart(base, 0));
    }

    @Test
    void createSavesWhenValid() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of());
        when(functionRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        CinemaFunction saved = service.createFunction(1L, 1L, new CinemaFunction(null, null, base, 100));
        assertSame(dune, saved.getMovie());
        assertSame(a, saved.getRoom());
    }

    @Test
    void createOverlapIsIllegalStateAndDoesNotSave() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(existing(dune, a, base)));
        ISE(() -> service.createFunction(1L, 1L, new CinemaFunction(null, null, base, 100)));
        verify(functionRepository, never()).save(any());
    }

    private void ISE(org.junit.jupiter.api.function.Executable e) {
        IllegalStateException ex = assertThrows(IllegalStateException.class, e);
        assertTrue(ex.getMessage().startsWith("La sala «Sala A» está ocupada por «Dune»"));
    }

    @Test
    void createPriceAndPastAreIllegalArgument() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(dune, a);
        lenient().when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of());
        assertEquals("El precio debe ser mayor a 0.", assertThrows(IllegalArgumentException.class,
                () -> service.createFunction(1L, 1L, new CinemaFunction(null, null, base, 0))).getMessage());
        assertEquals("La función debe empezar en el futuro.", assertThrows(IllegalArgumentException.class,
                () -> service.createFunction(1L, 1L, new CinemaFunction(null, null, LocalDateTime.now().minusHours(1), 100))).getMessage());
        assertEquals("La fecha y hora de inicio es obligatoria.", assertThrows(IllegalArgumentException.class,
                () -> service.createFunction(1L, 1L, new CinemaFunction(null, null, null, 100))).getMessage());
        verify(functionRepository, never()).save(any());
    }

    private ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> captureLog() {
        var appender = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
        appender.start();
        ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(CinemaFunctionService.class)).addAppender(appender);
        return appender;
    }

    private void stopLog(ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> appender) {
        ((ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(CinemaFunctionService.class)).detachAppender(appender);
    }

    @Test
    void deleteWithTicketsDeletesTicketsBeforeFunction() {
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), base);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.deleteByFunctionId(5L)).thenReturn(3);
        assertSame(f, service.deleteFunction(5L, 1L).orElseThrow());
        var order = inOrder(ticketRepository, functionRepository);
        order.verify(ticketRepository).deleteByFunctionId(5L);
        order.verify(functionRepository).deleteById(5L);
    }

    @Test
    void deletePastFunctionWithTicketsIsAllowed() {
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), now.minusDays(30));
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.deleteByFunctionId(5L)).thenReturn(7);
        assertSame(f, service.deleteFunction(5L, 1L).orElseThrow());
        var order = inOrder(ticketRepository, functionRepository);
        order.verify(ticketRepository).deleteByFunctionId(5L);
        order.verify(functionRepository).deleteById(5L);
    }

    @Test
    void deleteWithoutTicketsDeletes() {
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), base);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.deleteByFunctionId(5L)).thenReturn(0);
        assertEquals(Optional.of(f), service.deleteFunction(5L, 1L));
        verify(functionRepository).deleteById(5L);
    }

    @Test
    void deleteMissingReturnsEmptyAndTouchesNothing() {
        when(functionRepository.findById(5L)).thenReturn(Optional.empty());
        assertTrue(service.deleteFunction(5L, 1L).isEmpty());
        verify(functionRepository, never()).deleteById(any());
        verify(ticketRepository, never()).deleteByFunctionId(any());
    }

    @Test
    void deleteFunctionIsTransactionalSoAFailureRollsEverythingBack() throws Exception {
        // Atomicity comes from Spring's proxy honoring this annotation (checked live against PostgreSQL).
        assertNotNull(CinemaFunctionService.class.getMethod("deleteFunction", Long.class, Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class));
        assertTrue(CinemaFunctionService.class.getMethod("getDeleteImpact", Long.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class).readOnly());
    }

    @Test
    void deleteFailureOnFunctionPropagatesSoTheTransactionRollsBack() {
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), base);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        doThrow(new IllegalStateException("boom")).when(functionRepository).deleteById(5L);
        assertThrows(IllegalStateException.class, () -> service.deleteFunction(5L, 1L));
    }

    @Test
    void deleteWritesAuditLineWithActorTitleAndCountsOnly() {
        var appender = captureLog();
        try {
            CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), base);
            when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
            when(ticketRepository.deleteByFunctionId(5L)).thenReturn(4);
            service.deleteFunction(5L, 9L);
            assertEquals(1, appender.list.size());
            assertEquals(ch.qos.logback.classic.Level.INFO, appender.list.get(0).getLevel());
            assertEquals("Admin 9 eliminó la función 5 («Dune»): se eliminaron 4 entradas vendidas",
                    appender.list.get(0).getFormattedMessage());
            when(functionRepository.findById(6L)).thenReturn(Optional.empty());
            service.deleteFunction(6L, 9L);
            assertEquals(1, appender.list.size());
        } finally {
            stopLog(appender);
        }
    }

    // ---- delete impact ----

    @Test
    void impactUnknownIsEmpty() {
        when(functionRepository.findById(5L)).thenReturn(Optional.empty());
        assertTrue(service.getDeleteImpact(5L).isEmpty());
    }

    @Test
    void impactStartedBoundaryIsInclusiveAtStartTime() {
        CinemaFunction atStart = existing(movie(1, "Dune", 120), room(1, "Sala 1"), now);
        CinemaFunction justAfter = existing(movie(1, "Dune", 120), room(1, "Sala 1"), now.plusSeconds(1));
        CinemaFunction past = existing(movie(1, "Dune", 120), room(1, "Sala 1"), now.minusDays(1));
        when(functionRepository.findById(1L)).thenReturn(Optional.of(atStart));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(justAfter));
        when(functionRepository.findById(3L)).thenReturn(Optional.of(past));
        when(ticketRepository.countByFunctionId(1L)).thenReturn(2L);
        when(ticketRepository.countByFunctionId(2L)).thenReturn(0L);
        when(ticketRepository.countByFunctionId(3L)).thenReturn(5L);
        assertEquals(new org.example.dto.FunctionImpactDTO(2, true), service.getDeleteImpact(1L).orElseThrow());
        assertEquals(new org.example.dto.FunctionImpactDTO(0, false), service.getDeleteImpact(2L).orElseThrow());
        assertEquals(new org.example.dto.FunctionImpactDTO(5, true), service.getDeleteImpact(3L).orElseThrow());
        verify(ticketRepository, never()).deleteByFunctionId(any());
        verify(functionRepository, never()).deleteById(any());
    }

    // ---- edit ----

    private CinemaFunction fn(long id, Movie m, CinemaRoom r, LocalDateTime start, int price) {
        CinemaFunction f = new CinemaFunction(m, r, start, price);
        f.setId(id);
        return f;
    }

    private CinemaFunction stubEditable(long id, Movie m, CinemaRoom r, LocalDateTime start, long tickets) {
        CinemaFunction f = fn(id, m, r, start, 100);
        stubMovieRoom(m, r);
        lenient().when(functionRepository.findById(id)).thenReturn(Optional.of(f));
        lenient().when(ticketRepository.countByFunctionId(id)).thenReturn(tickets);
        lenient().when(functionRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        return f;
    }

    private String isEx(Class<? extends Exception> c, org.junit.jupiter.api.function.Executable e) {
        return assertThrows(c, e).getMessage();
    }

    @Test
    void updateUnknownIdIsEmpty() {
        when(functionRepository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.updateFunction(9L, new FunctionUpdateRequest(1L, 1L, base, 100)).isEmpty());
        verify(functionRepository, never()).save(any());
    }

    @Test
    void updateNullBodyAndIds() {
        assertEquals("El cuerpo de la solicitud es obligatorio.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(1L, null)));
        assertEquals("La película es obligatoria.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(1L, new FunctionUpdateRequest(null, 1L, base, 100))));
        assertEquals("La sala es obligatoria.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(1L, new FunctionUpdateRequest(1L, null, base, 100))));
    }

    @Test
    void updateStartedFunctionBlockedIncludingExactlyNow() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, now.minusMinutes(1), 0);
        String msg = "La función de «Dune» ya comenzó (" + now.minusMinutes(1).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm")) + "); no se puede editar.";
        assertEquals(msg, isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 200))));
        stubEditable(6, dune, a, now, 0);
        assertTrue(isEx(IllegalStateException.class, () -> service.updateFunction(6L, new FunctionUpdateRequest(1L, 1L, base, 200)))
                .contains("ya comenzó"));
        verify(functionRepository, never()).save(any());
    }

    @Test
    void updateStartingOneMinuteFromNowIsAllowed() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, now.plusMinutes(1), 0);
        assertTrue(service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 150)).isPresent());
    }

    @Test
    void updateWithTicketsOnlyPriceChangesAndSkipsSlotValidation() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        CinemaFunction f = stubEditable(5, dune, a, base, 4);
        CinemaFunction saved = service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 250)).orElseThrow();
        assertEquals(250, saved.getPrice());
        assertEquals(base, saved.getStartTime());
        assertSame(f, saved);
        verify(functionRepository, never()).findOverlapCandidates(any(), any(), any());
    }

    @Test
    void updateWithTicketsRejectsMovieRoomOrTimeChangeSingularAndPlural() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubMovieRoom(movie(2, "Otra", 90), room(2, "Sala B"));
        CinemaFunction f = stubEditable(5, dune, a, base, 3);
        String plural = "No se puede cambiar la película, la sala ni el horario: la función ya tiene 3 entradas vendidas. Solo se puede modificar el precio.";
        assertEquals(plural, isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(2L, 1L, base, 100))));
        assertEquals(plural, isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 2L, base, 100))));
        assertEquals(plural, isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base.plusMinutes(5), 100))));
        when(ticketRepository.countByFunctionId(5L)).thenReturn(1L);
        assertEquals("No se puede cambiar la película, la sala ni el horario: la función ya tiene 1 entrada vendida. Solo se puede modificar el precio.",
                isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 2L, base, 100))));
        assertEquals(100, f.getPrice());
        verify(functionRepository, never()).save(any());
    }

    @Test
    void updatePriceZeroRejectedInBothModes() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, base, 2);
        assertEquals("El precio debe ser mayor a 0.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 0))));
        stubEditable(6, dune, a, base.plusDays(1), 0);
        assertEquals("El precio debe ser mayor a 0.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(6L, new FunctionUpdateRequest(1L, 1L, base.plusDays(1), 0))));
        verify(functionRepository, never()).save(any());
    }

    @Test
    void updateWithoutTicketsChangesEverything() {
        Movie dune = movie(1, "Dune", 120);
        Movie other = movie(2, "Otra", 90);
        CinemaRoom a = room(1, "Sala A");
        CinemaRoom b = room(2, "Sala B");
        stubMovieRoom(other, b);
        stubEditable(5, dune, a, base, 0);
        when(functionRepository.findOverlapCandidates(eq(2L), any(), any())).thenReturn(List.of());
        CinemaFunction saved = service.updateFunction(5L, new FunctionUpdateRequest(2L, 2L, base.plusDays(1), 300)).orElseThrow();
        assertSame(other, saved.getMovie());
        assertSame(b, saved.getRoom());
        assertEquals(base.plusDays(1), saved.getStartTime());
        assertEquals(300, saved.getPrice());
    }

    @Test
    void updateWithoutTicketsRejectsPastStartMissingMovieAndOverlapWithAnother() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        CinemaFunction self = stubEditable(5, dune, a, base, 0);
        assertEquals("La función debe empezar en el futuro.",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, now.minusHours(1), 100))));
        when(movieRepository.findById(7L)).thenReturn(Optional.empty());
        assertEquals("Película no encontrada con ID: 7",
                isEx(IllegalArgumentException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(7L, 1L, base, 100))));
        CinemaFunction another = fn(6, dune, a, base.plusMinutes(60), 100);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(self, another));
        assertTrue(isEx(IllegalStateException.class, () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base, 100)))
                .startsWith("La sala «Sala A» está ocupada por «Dune»"));
        verify(functionRepository, never()).save(any());
    }

    @Test
    void updateMovingInsideOwnSlotDoesNotSelfConflict() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        CinemaFunction self = stubEditable(5, dune, a, base, 0);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(self));
        CinemaFunction saved = service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base.plusMinutes(10), 100)).orElseThrow();
        assertEquals(base.plusMinutes(10), saved.getStartTime());
    }

    @Test
    void updateBackToBackBoundaryWithAnotherFunction() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, base.plusDays(2), 0);
        CinemaFunction another = fn(6, dune, a, base, 100); // ends base+135 incl. buffer
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(another));
        assertTrue(service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base.plusMinutes(135), 100)).isPresent());
        assertThrows(IllegalStateException.class,
                () -> service.updateFunction(5L, new FunctionUpdateRequest(1L, 1L, base.plusMinutes(134), 100)));
    }

    @Test
    void checkWithFunctionIdReportsTicketsSoldAndLockError() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, base, 1);
        stubMovieRoom(movie(2, "Otra", 90), room(2, "Sala B"));
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 2L, base, 0, 5L));
        assertEquals(1, r.ticketsSold());
        assertEquals(List.of(
                "No se puede cambiar la película, la sala ni el horario: la función ya tiene 1 entrada vendida. Solo se puede modificar el precio.",
                "El precio debe ser mayor a 0."), r.errors());
        assertEquals(base.plusMinutes(120), r.endTime());
        verify(functionRepository, never()).save(any());
    }

    @Test
    void checkWithFunctionIdPriceOnlyHasNoErrors() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        stubEditable(5, dune, a, base, 2);
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 300, 5L));
        assertTrue(r.errors().isEmpty());
        assertEquals(2, r.ticketsSold());
    }

    @Test
    void checkWithFunctionIdIgnoresItselfAndReportsOthersAndStarted() {
        Movie dune = movie(1, "Dune", 120);
        CinemaRoom a = room(1, "Sala A");
        CinemaFunction self = stubEditable(5, dune, a, base, 0);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(self));
        FunctionCheckResponse ok = service.checkFunction(new FunctionCheckRequest(1L, 1L, base.plusMinutes(10), 100, 5L));
        assertTrue(ok.errors().isEmpty());
        assertEquals(0, ok.ticketsSold());
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(self, fn(6, dune, a, base.plusMinutes(60), 100)));
        assertEquals(1, service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100, 5L)).errors().size());
        stubEditable(7, dune, a, now.minusMinutes(5), 0);
        assertTrue(service.checkFunction(new FunctionCheckRequest(1L, 1L, base.plusDays(3), 100, 7L)).errors().get(0).contains("ya comenzó"));
    }

    @Test
    void checkWithUnknownFunctionId() {
        Movie dune = movie(1, "Dune", 120);
        stubMovieRoom(dune, room(1, "Sala A"));
        when(functionRepository.findById(9L)).thenReturn(Optional.empty());
        assertEquals("Función no encontrada",
                isEx(IllegalArgumentException.class, () -> service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100, 9L))));
    }

    @Test
    void checkWithoutFunctionIdKeepsCreateBehaviourAndZeroTickets() {
        Movie dune = movie(1, "Dune", 120);
        stubMovieRoom(dune, room(1, "Sala A"));
        FunctionCheckResponse r = service.checkFunction(new FunctionCheckRequest(1L, 1L, base, 100));
        assertEquals(0, r.ticketsSold());
        assertTrue(r.errors().isEmpty());
        verify(ticketRepository, never()).countByFunctionId(any());
    }

    // ---- lengthening a movie ----

    private CinemaFunction fn(long id, Movie m, CinemaRoom r, LocalDateTime start) {
        CinemaFunction f = existing(m, r, start);
        f.setId(id);
        return f;
    }

    private static final java.time.format.DateTimeFormatter DH = java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm");
    private static final java.time.format.DateTimeFormatter H = java.time.format.DateTimeFormatter.ofPattern("HH:mm");

    @Test
    void lengtheningWithoutUpcomingFunctionsChecksNothing() {
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of());
        service.assertMovieCanBeLengthened(1L, 500);
        verify(functionRepository, never()).findOverlapCandidates(any(), any(), any());
    }

    @Test
    void lengtheningConflictInSameRoomThrowsNamingFunctionRoomAndOtherMovie() {
        Movie dune = movie(1, "Dune", 100);
        Movie alien = movie(2, "Alien", 90);
        CinemaRoom r = room(1, "Sala 1");
        CinemaFunction mine = fn(10, dune, r, base);
        LocalDateTime alienStart = base.plusMinutes(140);
        CinemaFunction other = fn(11, alien, r, alienStart);
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of(mine));
        when(movieRepository.findMaxLengthMin()).thenReturn(120);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(mine, other));
        String msg = assertThrows(IllegalStateException.class, () -> service.assertMovieCanBeLengthened(1L, 130)).getMessage();
        assertEquals("No se puede alargar la película a 130 min: la función de «Dune» del " + base.format(DH)
                + " en la sala «Sala 1» chocaría con «Alien» de " + alienStart.format(H) + " a "
                + alienStart.plusMinutes(90 + 15).format(H) + " (incluye 15 min de limpieza).", msg);
    }

    @Test
    void lengtheningWithoutRealOverlapPasses() {
        Movie dune = movie(1, "Dune", 100);
        CinemaRoom r = room(1, "Sala 1");
        CinemaFunction mine = fn(10, dune, r, base);
        // new end = base+145; other starts exactly then: touching is not overlapping
        CinemaFunction other = fn(11, movie(2, "Alien", 90), r, base.plusMinutes(145));
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of(mine));
        when(movieRepository.findMaxLengthMin()).thenReturn(120);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(mine, other));
        assertDoesNotThrow(() -> service.assertMovieCanBeLengthened(1L, 130));
    }

    @Test
    void lengtheningUsesWindowWithMaxOfCatalogAndNewLength() {
        Movie dune = movie(1, "Dune", 50);
        CinemaRoom r = room(3, "Sala 3");
        CinemaFunction mine = fn(10, dune, r, base);
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of(mine));
        when(movieRepository.findMaxLengthMin()).thenReturn(60);
        when(functionRepository.findOverlapCandidates(any(), any(), any())).thenReturn(List.of(mine));
        service.assertMovieCanBeLengthened(1L, 130);
        verify(functionRepository).findOverlapCandidates(3L, base.minusMinutes(130 + 15), base.plusMinutes(130 + 15));
    }

    @Test
    void lengtheningUsesNewLengthForTwoFunctionsOfSameMovieInSameRoom() {
        Movie dune = movie(1, "Dune", 100);
        CinemaRoom r = room(1, "Sala 1");
        CinemaFunction f1 = fn(10, dune, r, base);
        CinemaFunction f2 = fn(11, dune, r, base.plusMinutes(120)); // fine with 100 (ends 115), not with 130 (ends 145)
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of(f1, f2));
        when(movieRepository.findMaxLengthMin()).thenReturn(100);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(f1, f2));
        String msg = assertThrows(IllegalStateException.class, () -> service.assertMovieCanBeLengthened(1L, 130)).getMessage();
        assertTrue(msg.contains("la función de «Dune» del " + base.format(DH)), msg);
        assertTrue(msg.contains("chocaría con «Dune»"), msg);
    }

    @Test
    void lengtheningIgnoresTheFunctionItself() {
        CinemaRoom r = room(1, "Sala 1");
        CinemaFunction mine = fn(10, movie(1, "Dune", 100), r, base);
        when(functionRepository.findUpcomingByMovieId(1L, now)).thenReturn(List.of(mine));
        when(movieRepository.findMaxLengthMin()).thenReturn(100);
        when(functionRepository.findOverlapCandidates(eq(1L), any(), any())).thenReturn(List.of(mine));
        assertDoesNotThrow(() -> service.assertMovieCanBeLengthened(1L, 300));
    }
}
