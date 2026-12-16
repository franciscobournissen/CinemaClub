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
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CinemaFunctionServiceTest {

    @Mock CinemaFunctionRepository functionRepository;
    @Mock MovieRepository movieRepository;
    @Mock CinemaRoomRepository roomRepository;
    @Mock TicketRepository ticketRepository;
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

    @Test
    void deleteWithoutTicketsDeletes() {
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), base);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.countByFunctionId(5L)).thenReturn(0L);
        assertEquals(Optional.of(f), service.deleteFunction(5L));
        verify(functionRepository).deleteById(5L);
    }

    @Test
    void deleteMissingReturnsEmpty() {
        when(functionRepository.findById(5L)).thenReturn(Optional.empty());
        assertTrue(service.deleteFunction(5L).isEmpty());
        verify(functionRepository, never()).deleteById(any());
    }

    @Test
    void deleteWithTicketsIsBlockedSingularAndPlural() {
        LocalDateTime t = LocalDateTime.of(2030, 12, 20, 20, 0);
        CinemaFunction f = existing(movie(1, "Dune", 120), room(1, "Sala 1"), t);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.countByFunctionId(5L)).thenReturn(3L);
        assertEquals("No se puede eliminar la función de «Dune» del 20/12 20:00 en Sala 1: tiene 3 entradas vendidas.",
                assertThrows(IllegalStateException.class, () -> service.deleteFunction(5L)).getMessage());
        when(ticketRepository.countByFunctionId(5L)).thenReturn(1L);
        assertEquals("No se puede eliminar la función de «Dune» del 20/12 20:00 en Sala 1: tiene 1 entrada vendida.",
                assertThrows(IllegalStateException.class, () -> service.deleteFunction(5L)).getMessage());
        verify(functionRepository, never()).deleteById(any());
    }
}
