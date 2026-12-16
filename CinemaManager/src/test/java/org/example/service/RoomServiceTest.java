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

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomServiceTest {

    @Mock CinemaRoomRepository roomRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock TicketRepository ticketRepository;
    @InjectMocks RoomService service;

    @BeforeEach
    void echoSave() {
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

    @Test
    void delete_unknownIsEmpty() {
        when(roomRepository.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.deleteRoom(9L).isEmpty());
        verify(roomRepository, never()).deleteById(any());
    }

    @Test
    void delete_freeRoomDeletedAndReturned() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.countByRoomId(1L)).thenReturn(0L);
        assertEquals("Sala 1", service.deleteRoom(1L).orElseThrow().getName());
        verify(roomRepository).deleteById(1L);
    }

    @Test
    void delete_singularMessage() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.countByRoomId(1L)).thenReturn(1L);
        String msg = assertThrows(IllegalStateException.class, () -> service.deleteRoom(1L)).getMessage();
        assertEquals("No se puede eliminar «Sala 1»: tiene 1 función programada. Eliminá o reprogramá sus funciones primero.", msg);
        verify(roomRepository, never()).deleteById(any());
    }

    @Test
    void delete_pluralMessage() {
        when(roomRepository.findById(1L)).thenReturn(Optional.of(existing()));
        when(functionRepository.countByRoomId(1L)).thenReturn(3L);
        String msg = assertThrows(IllegalStateException.class, () -> service.deleteRoom(1L)).getMessage();
        assertEquals("No se puede eliminar «Sala 1»: tiene 3 funciones programadas. Eliminá o reprogramá sus funciones primero.", msg);
        verify(roomRepository, never()).deleteById(any());
    }
}
