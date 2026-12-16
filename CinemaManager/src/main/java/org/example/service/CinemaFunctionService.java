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

import org.example.dto.FunctionCheckRequest;
import org.example.dto.FunctionCheckResponse;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class CinemaFunctionService {

    /** Minutes the room needs after each function before the next one can start. */
    public static final int CLEANING_BUFFER_MIN = 15;

    private static final DateTimeFormatter HOUR = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DAY_HOUR = DateTimeFormatter.ofPattern("dd/MM HH:mm");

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

    private static void requireIds(Long movieId, Long roomId) {
        if (movieId == null) {
            throw new IllegalArgumentException("La película es obligatoria.");
        }
        if (roomId == null) {
            throw new IllegalArgumentException("La sala es obligatoria.");
        }
    }

    private Movie findMovie(Long movieId) {
        if (movieId == null) {
            throw new IllegalArgumentException("La película es obligatoria.");
        }
        return movieRepository.findById(movieId)
                .orElseThrow(() -> new IllegalArgumentException("Película no encontrada con ID: " + movieId));
    }

    private CinemaRoom findRoom(Long roomId) {
        if (roomId == null) {
            throw new IllegalArgumentException("La sala es obligatoria.");
        }
        return roomRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException("Sala no encontrada con ID: " + roomId));
    }

    /** Result of the shared validation: non-overlap problems first, overlaps (conflicts) apart. */
    private record Validation(List<String> invalid, List<String> conflicts) {
        List<String> all() {
            List<String> all = new ArrayList<>(invalid);
            all.addAll(conflicts);
            return all;
        }
    }

    /**
     * Lower bound (exclusive) for the start of any function that could overlap one starting at
     * {@code newStart}. An existing function overlaps only if existingStart + its length + buffer > newStart;
     * its length is at most {@code maxLengthMin}, so existingStart > newStart - (maxLengthMin + buffer).
     * The window is a superset of every real conflict; the exact check stays in {@link #validate}.
     */
    static LocalDateTime earliestCandidateStart(LocalDateTime newStart, int maxLengthMin) {
        return newStart.minusMinutes((long) maxLengthMin + CLEANING_BUFFER_MIN);
    }

    /** Single source of truth for both the dry-run check and the real create. */
    private Validation validate(Movie movie, CinemaRoom room, LocalDateTime start, int price) {
        List<String> invalid = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();

        if (start == null) {
            invalid.add("La fecha y hora de inicio es obligatoria.");
        } else if (!start.isAfter(LocalDateTime.now())) {
            invalid.add("La función debe empezar en el futuro.");
        }
        if (price <= 0) {
            invalid.add("El precio debe ser mayor a 0.");
        }
        if (start != null) {
            LocalDateTime newEnd = start.plusMinutes(movie.getLengthMin() + CLEANING_BUFFER_MIN);
            LocalDateTime earliestStart = earliestCandidateStart(start, movieRepository.findMaxLengthMin());
            for (CinemaFunction other : functionRepository.findOverlapCandidates(room.getId(), earliestStart, newEnd)) {
                LocalDateTime otherStart = other.getStartTime();
                LocalDateTime otherEnd = otherStart.plusMinutes(other.getMovie().getLengthMin() + CLEANING_BUFFER_MIN);
                if (start.isBefore(otherEnd) && otherStart.isBefore(newEnd)) {
                    conflicts.add("La sala «" + room.getName() + "» está ocupada por «" + other.getMovie().getTitle()
                            + "» de " + otherStart.format(HOUR) + " a " + otherEnd.format(HOUR)
                            + " (incluye " + CLEANING_BUFFER_MIN + " min de limpieza).");
                }
            }
        }
        return new Validation(invalid, conflicts);
    }

    /** Dry run: validates exactly like createFunction but never saves. */
    public FunctionCheckResponse checkFunction(FunctionCheckRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        requireIds(request.movieId(), request.roomId());
        Movie movie = findMovie(request.movieId());
        CinemaRoom room = findRoom(request.roomId());
        Validation v = validate(movie, room, request.startTime(), request.price());
        LocalDateTime end = request.startTime() == null ? null
                : request.startTime().plusMinutes(movie.getLengthMin());
        return new FunctionCheckResponse(end, v.all());
    }

    public CinemaFunction createFunction(Long movieId, Long roomId, CinemaFunction functionDetails) {
        if (functionDetails == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        requireIds(movieId, roomId);
        Movie movie = findMovie(movieId);
        CinemaRoom room = findRoom(roomId);

        Validation v = validate(movie, room, functionDetails.getStartTime(), functionDetails.getPrice());
        if (!v.invalid().isEmpty()) {
            throw new IllegalArgumentException(v.invalid().get(0));
        }
        if (!v.conflicts().isEmpty()) {
            throw new IllegalStateException(v.conflicts().get(0));
        }

        functionDetails.setMovie(movie);
        functionDetails.setRoom(room);

        return functionRepository.save(functionDetails);
    }

    public Optional<CinemaFunction> deleteFunction(Long id) {
        Optional<CinemaFunction> function = functionRepository.findById(id);
        if (function.isPresent()) {
            CinemaFunction f = function.get();
            long tickets = ticketRepository.countByFunctionId(id);
            if (tickets > 0) {
                throw new IllegalStateException("No se puede eliminar la función de «" + f.getMovie().getTitle()
                        + "» del " + f.getStartTime().format(DAY_HOUR) + " en " + f.getRoom().getName()
                        + ": tiene " + tickets + (tickets == 1 ? " entrada vendida." : " entradas vendidas."));
            }
            functionRepository.deleteById(id);
        }
        return function;
    }
}
