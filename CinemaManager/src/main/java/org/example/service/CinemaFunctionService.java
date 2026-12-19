package org.example.service;
import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.model.Movie;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.MovieRepository;
import org.example.repository.TicketRepository;
import org.example.dto.SeatDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.example.dto.FunctionCheckRequest;
import org.example.dto.FunctionCheckResponse;
import org.example.dto.FunctionUpdateRequest;
import org.example.dto.FunctionImpactDTO;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

@Service
public class CinemaFunctionService {

    /** Minutes the room needs after each function before the next one can start. */
    public static final int CLEANING_BUFFER_MIN = 15;

    private static final Logger log = LoggerFactory.getLogger(CinemaFunctionService.class);

    private static final DateTimeFormatter HOUR = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DAY_HOUR = DateTimeFormatter.ofPattern("dd/MM HH:mm");

    private final CinemaFunctionRepository functionRepository;
    private final MovieRepository movieRepository;
    private final CinemaRoomRepository roomRepository;
    private final TicketRepository ticketRepository;
    private final Clock clock;

    public CinemaFunctionService(CinemaFunctionRepository functionRepository,
                                 MovieRepository movieRepository,
                                 CinemaRoomRepository roomRepository,
                                 TicketRepository ticketRepository,
                                 Clock clock) {
        this.clock = clock;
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
    private Validation validate(Movie movie, CinemaRoom room, LocalDateTime start, int price, Long excludeFunctionId) {
        List<String> invalid = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();

        if (start == null) {
            invalid.add("La fecha y hora de inicio es obligatoria.");
        } else if (!start.isAfter(LocalDateTime.now(clock))) {
            invalid.add("La función debe empezar en el futuro.");
        }
        if (price <= 0) {
            invalid.add("El precio debe ser mayor a 0.");
        }
        if (room.getCapacity() == 0) {
            invalid.add("La sala «" + room.getName() + "» no tiene butacas habilitadas.");
        }
        if (start != null) {
            LocalDateTime newEnd = start.plusMinutes(movie.getLengthMin() + CLEANING_BUFFER_MIN);
            LocalDateTime earliestStart = earliestCandidateStart(start, movieRepository.findMaxLengthMin());
            for (CinemaFunction other : functionRepository.findOverlapCandidates(room.getId(), earliestStart, newEnd)) {
                if (excludeFunctionId != null && excludeFunctionId.equals(other.getId())) {
                    continue;
                }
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

    /**
     * Guards a movie's duration increase: every upcoming function of the movie is re-checked against the
     * other functions of its room using {@code newLengthMin} for this movie (including its other functions in
     * the same room). Throws IllegalStateException on the first conflict; never saves anything.
     */
    public void assertMovieCanBeLengthened(Long movieId, int newLengthMin) {
        List<CinemaFunction> upcoming = functionRepository.findUpcomingByMovieId(movieId, LocalDateTime.now(clock));
        if (upcoming.isEmpty()) {
            return;
        }
        int window = Math.max(movieRepository.findMaxLengthMin(), newLengthMin);
        for (CinemaFunction mine : upcoming) {
            LocalDateTime start = mine.getStartTime();
            LocalDateTime newEnd = start.plusMinutes(newLengthMin + CLEANING_BUFFER_MIN);
            for (CinemaFunction other : functionRepository.findOverlapCandidates(
                    mine.getRoom().getId(), earliestCandidateStart(start, window), newEnd)) {
                if (mine.getId() != null && mine.getId().equals(other.getId())) {
                    continue;
                }
                boolean sameMovie = Objects.equals(movieId, other.getMovie().getId());
                int otherLength = sameMovie ? newLengthMin : other.getMovie().getLengthMin();
                LocalDateTime otherStart = other.getStartTime();
                LocalDateTime otherEnd = otherStart.plusMinutes(otherLength + CLEANING_BUFFER_MIN);
                if (start.isBefore(otherEnd) && otherStart.isBefore(newEnd)) {
                    throw new IllegalStateException("No se puede alargar la película a " + newLengthMin
                            + " min: la función de «" + mine.getMovie().getTitle() + "» del " + start.format(DAY_HOUR)
                            + " en la sala «" + mine.getRoom().getName() + "» chocaría con «"
                            + other.getMovie().getTitle() + "» de " + otherStart.format(HOUR) + " a "
                            + otherEnd.format(HOUR) + " (incluye " + CLEANING_BUFFER_MIN + " min de limpieza).");
                }
            }
        }
    }

    /** Dry run: validates exactly like createFunction but never saves. */
    public FunctionCheckResponse checkFunction(FunctionCheckRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        requireIds(request.movieId(), request.roomId());
        if (request.functionId() != null) {
            CinemaFunction current = functionRepository.findById(request.functionId())
                    .orElseThrow(() -> new IllegalArgumentException("Función no encontrada"));
            EditEvaluation e = evaluateEdit(current, request.movieId(), request.roomId(),
                    request.startTime(), request.price());
            LocalDateTime end = request.startTime() == null ? null
                    : request.startTime().plusMinutes(e.movie().getLengthMin());
            return new FunctionCheckResponse(end, e.all(), e.ticketsSold());
        }
        Movie movie = findMovie(request.movieId());
        CinemaRoom room = findRoom(request.roomId());
        Validation v = validate(movie, room, request.startTime(), request.price(), null);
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

        Validation v = validate(movie, room, functionDetails.getStartTime(), functionDetails.getPrice(), null);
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

    /** Result of validating an edit: state rules (started/locked), invalid input and overlaps, apart. */
    private record EditEvaluation(Movie movie, long ticketsSold, List<String> state,
                                  List<String> invalid, List<String> conflicts) {
        List<String> all() {
            List<String> all = new ArrayList<>(state);
            all.addAll(invalid);
            all.addAll(conflicts);
            return all;
        }
    }

    /** Single source of truth for both the edit dry-run and the real update. */
    private EditEvaluation evaluateEdit(CinemaFunction current, Long movieId, Long roomId,
                                        LocalDateTime start, int price) {
        long tickets = ticketRepository.countByFunctionId(current.getId());
        List<String> state = new ArrayList<>();
        if (!current.getStartTime().isAfter(LocalDateTime.now(clock))) {
            state.add("La función de «" + current.getMovie().getTitle() + "» ya comenzó ("
                    + current.getStartTime().format(DAY_HOUR) + "); no se puede editar.");
        }
        if (tickets > 0) {
            boolean changed = !movieId.equals(current.getMovie().getId())
                    || !roomId.equals(current.getRoom().getId())
                    || !current.getStartTime().equals(start);
            if (changed) {
                state.add("No se puede cambiar la película, la sala ni el horario: la función ya tiene " + tickets
                        + (tickets == 1 ? " entrada vendida." : " entradas vendidas.")
                        + " Solo se puede modificar el precio.");
            }
            List<String> invalid = new ArrayList<>();
            if (price <= 0) {
                invalid.add("El precio debe ser mayor a 0.");
            }
            Movie shown = movieId.equals(current.getMovie().getId()) ? current.getMovie()
                    : movieRepository.findById(movieId).orElse(current.getMovie());
            return new EditEvaluation(shown, tickets, state, invalid, new ArrayList<>());
        }
        Movie movie = findMovie(movieId);
        CinemaRoom room = findRoom(roomId);
        Validation v = validate(movie, room, start, price, current.getId());
        return new EditEvaluation(movie, tickets, state, v.invalid(), v.conflicts());
    }

    /** Empty when the function does not exist. */
    public Optional<CinemaFunction> updateFunction(Long id, FunctionUpdateRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        requireIds(request.movieId(), request.roomId());
        Optional<CinemaFunction> found = functionRepository.findById(id);
        if (found.isEmpty()) {
            return found;
        }
        CinemaFunction f = found.get();
        EditEvaluation e = evaluateEdit(f, request.movieId(), request.roomId(), request.startTime(), request.price());
        if (!e.state().isEmpty()) {
            throw new IllegalStateException(e.state().get(0));
        }
        if (!e.invalid().isEmpty()) {
            throw new IllegalArgumentException(e.invalid().get(0));
        }
        if (!e.conflicts().isEmpty()) {
            throw new IllegalStateException(e.conflicts().get(0));
        }
        f.setPrice(request.price());
        if (e.ticketsSold() == 0) {
            f.setMovie(e.movie());
            f.setRoom(findRoom(request.roomId()));
            f.setStartTime(request.startTime());
        }
        return Optional.of(functionRepository.save(f));
    }

    /** Read-only dry run for the delete warning; empty when the function does not exist. */
    @Transactional(readOnly = true)
    public Optional<FunctionImpactDTO> getDeleteImpact(Long id) {
        return functionRepository.findById(id).map(f -> new FunctionImpactDTO(
                ticketRepository.countByFunctionId(id),
                !f.getStartTime().isAfter(LocalDateTime.now(clock))));
    }

    /**
     * Always allowed: hard-deletes the function's tickets and then the function in ONE transaction
     * (any failure rolls everything back). Empty when the function does not exist.
     */
    @Transactional
    public Optional<CinemaFunction> deleteFunction(Long id, Long actorId) {
        Optional<CinemaFunction> function = functionRepository.findById(id);
        if (function.isPresent()) {
            CinemaFunction f = function.get();
            int tickets = ticketRepository.deleteByFunctionId(id);
            functionRepository.deleteById(id);
            AuditLog.info(log, "Admin {} eliminó la función {} («{}»): se eliminaron {} entradas vendidas",
                    actorId, id, f.getMovie().getTitle(), tickets);
        }
        return function;
    }
}
