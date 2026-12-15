package org.example.service;
import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.MovieRepository;
import org.example.repository.TicketRepository;
import org.example.dto.SeatDTO;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CinemaFunctionService {

    private final CinemaFunctionRepository functionRepository;
    private final MovieRepository movieRepository;
    private final CinemaRoomRepository roomRepository;
    private final TicketRepository ticketRepository;

    public CinemaFunctionService(CinemaFunctionRepository functionRepository,
                                 MovieRepository movieRepository,
                                 CinemaRoomRepository roomRepository,
                                 TicketRepository ticketRepository) {
        this.ticketRepository = ticketRepository;
        this.functionRepository = functionRepository;
        this.movieRepository = movieRepository;
        this.roomRepository = roomRepository;
    }

    public List<CinemaFunction> getAllFunctions() {
        return functionRepository.findAll();
    }

    public List<SeatDTO> getOccupiedSeats(Long functionId) {
        functionRepository.findById(functionId)
                .orElseThrow(() -> new IllegalArgumentException("Función no encontrada"));
        return ticketRepository.findOccupiedSeats(functionId);
    }

    public CinemaFunction createFunction(Long movieId, Long roomId, CinemaFunction functionDetails) {

        Movie movie = movieRepository.findById(movieId)
                .orElseThrow(() -> new IllegalArgumentException("Película no encontrada con ID: " + movieId));

        CinemaRoom room = roomRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException("Sala no encontrada con ID: " + roomId));

        functionDetails.setMovie(movie);
        functionDetails.setRoom(room);

        return functionRepository.save(functionDetails);
    }
}