package org.example.service;

import org.example.dto.FunctionCheckRequest;
import org.example.model.CinemaFunction;
import org.example.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class NullSafetyTest {

    @Mock CinemaRoomRepository roomRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock TicketRepository ticketRepository;
    @Mock MovieRepository movieRepository;
    @Spy java.time.Clock clock = java.time.Clock.systemDefaultZone();
    @InjectMocks RoomService roomService;
    @InjectMocks MovieService movieService;
    @InjectMocks CinemaFunctionService functionService;

    private void assertBadRequest(String expected, org.junit.jupiter.api.function.Executable call) {
        assertEquals(expected, assertThrows(IllegalArgumentException.class, call).getMessage());
    }

    @Test
    void roomCreateNull() {
        assertBadRequest("El cuerpo de la solicitud es obligatorio.", () -> roomService.createRoom(null));
        verifyNoInteractions(roomRepository);
    }

    @Test
    void roomUpdateNull() {
        assertBadRequest("El cuerpo de la solicitud es obligatorio.", () -> roomService.updateRoom(1L, null));
        verifyNoInteractions(roomRepository);
    }

    @Test
    void movieCreateNull() {
        assertBadRequest("El cuerpo de la solicitud es obligatorio.", () -> movieService.createMovie(null));
        verifyNoInteractions(movieRepository);
    }

    @Test
    void checkNullRequest() {
        assertBadRequest("El cuerpo de la solicitud es obligatorio.", () -> functionService.checkFunction(null));
    }

    @Test
    void checkNullMovieAndRoom() {
        LocalDateTime t = LocalDateTime.now().plusDays(1);
        assertBadRequest("La película es obligatoria.",
                () -> functionService.checkFunction(new FunctionCheckRequest(null, 1L, t, 10)));
        assertBadRequest("La sala es obligatoria.",
                () -> functionService.checkFunction(new FunctionCheckRequest(1L, null, t, 10)));
        verifyNoInteractions(movieRepository, roomRepository);
    }

    @Test
    void createNullDetailsAndIds() {
        assertBadRequest("El cuerpo de la solicitud es obligatorio.",
                () -> functionService.createFunction(1L, 1L, null));
        assertBadRequest("La película es obligatoria.",
                () -> functionService.createFunction(null, 1L, new CinemaFunction()));
        assertBadRequest("La sala es obligatoria.",
                () -> functionService.createFunction(1L, null, new CinemaFunction()));
        verifyNoInteractions(movieRepository, roomRepository);
    }
}
