package org.example.service;

import org.example.dto.SeatDTO;
import org.example.model.CinemaFunction;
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
}
