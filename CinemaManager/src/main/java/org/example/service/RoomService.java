package org.example.service;

import org.example.dto.RoomImpactDTO;
import org.example.dto.TotalAndUpcoming;
import org.example.model.CinemaRoom;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.TicketRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.example.dto.SeatDTO;
import org.example.model.SeatPosition;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class RoomService {

    private static final Logger log = LoggerFactory.getLogger(RoomService.class);

    static final int MAX_ROWS = 30;
    static final int MAX_COLS = 40;
    static final int MAX_NAME = 50;

    private final CinemaRoomRepository roomRepository;
    private final CinemaFunctionRepository functionRepository;
    private final TicketRepository ticketRepository;
    private final Clock clock;

    public RoomService(CinemaRoomRepository roomRepository, CinemaFunctionRepository functionRepository,
                       TicketRepository ticketRepository, Clock clock) {
        this.clock = clock;
        this.roomRepository = roomRepository;
        this.functionRepository = functionRepository;
        this.ticketRepository = ticketRepository;
    }

    public List<CinemaRoom> getAllRooms() {
        return roomRepository.findAll();
    }

    public CinemaRoom createRoom(CinemaRoom input) {
        if (input == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String name = validate(input);
        if (roomRepository.existsByNameIgnoreCase(name)) {
            throw duplicate(name);
        }
        Set<SeatPosition> seats = input.isDisabledSeatsSpecified()
                ? checkedSeats(input.getDisabledSeats(), input.getTotalRows(), input.getTotalCols()) : Set.of();
        CinemaRoom room = new CinemaRoom(name, input.getTotalRows(), input.getTotalCols());
        room.replaceDisabledSeats(seats);
        return roomRepository.save(room);
    }

    @Transactional
    public Optional<CinemaRoom> updateRoom(Long id, CinemaRoom input) {
        if (input == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        Optional<CinemaRoom> found = roomRepository.findById(id);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        String name = validate(input);
        if (roomRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw duplicate(name);
        }
        CinemaRoom room = found.get();
        int rows = input.getTotalRows();
        int cols = input.getTotalCols();
        if (rows < room.getTotalRows() || cols < room.getTotalCols()) {
            checkSoldSeatsFit(room, rows, cols);
        }
        Set<SeatPosition> seats;
        if (input.isDisabledSeatsSpecified()) {
            seats = checkedSeats(input.getDisabledSeats(), rows, cols);
            if (!seats.isEmpty()) {
                checkNoFutureTickets(room, seats);
            }
        } else {
            // Se conservan las actuales; las que quedan fuera de las nuevas dimensiones ya no existen.
            seats = new HashSet<>();
            for (SeatPosition p : room.getDisabledSeats()) {
                if (inside(p, rows, cols)) {
                    seats.add(p);
                }
            }
        }
        room.setName(name);
        room.replaceDisabledSeats(seats);
        room.setTotalRows(rows);
        room.setTotalCols(cols);
        return Optional.of(roomRepository.save(room));
    }

    /** Read-only dry run for the delete warning; empty when the room does not exist. */
    @Transactional(readOnly = true)
    public Optional<RoomImpactDTO> getDeleteImpact(Long id) {
        if (roomRepository.findById(id).isEmpty()) {
            return Optional.empty();
        }
        LocalDateTime now = LocalDateTime.now(clock);
        TotalAndUpcoming functions = functionRepository.countFunctionsByRoomId(id, now);
        TotalAndUpcoming tickets = ticketRepository.countTicketsByRoomId(id, now);
        return Optional.of(new RoomImpactDTO(functions.total(), functions.upcoming(),
                tickets.total(), tickets.upcoming()));
    }

    /**
     * Always allowed: in ONE transaction hard-deletes the tickets of every function of the room,
     * then those functions, then the room (any failure rolls everything back).
     * Empty when the room does not exist.
     */
    @Transactional
    public Optional<CinemaRoom> deleteRoom(Long id, Long actorId) {
        Optional<CinemaRoom> room = roomRepository.findById(id);
        if (room.isPresent()) {
            int tickets = ticketRepository.deleteByRoomId(id);
            int functions = functionRepository.deleteByRoomId(id);
            roomRepository.deleteById(id);
            AuditLog.info(log, "Admin {} eliminó la sala {} («{}»): se eliminaron {} funciones y {} entradas vendidas",
                    actorId, id, room.get().getName(), functions, tickets);
        }
        return room;
    }

    private static boolean inside(SeatPosition p, int rows, int cols) {
        return p.getRowNumber() >= 1 && p.getRowNumber() <= rows && p.getColNumber() >= 1 && p.getColNumber() <= cols;
    }

    private Set<SeatPosition> checkedSeats(Set<SeatPosition> submitted, int rows, int cols) {
        Set<SeatPosition> result = new HashSet<>();
        for (SeatPosition p : submitted) {
            if (p == null) {
                throw new IllegalArgumentException("Las butacas inhabilitadas no pueden contener elementos vacíos.");
            }
            if (!inside(p, rows, cols)) {
                throw new IllegalArgumentException("La butaca Fila " + p.getRowNumber() + " Columna "
                        + p.getColNumber() + " no existe en la sala (" + rows + " filas x " + cols + " columnas).");
            }
            result.add(p);
        }
        return result;
    }

    private void checkNoFutureTickets(CinemaRoom room, Set<SeatPosition> seats) {
        List<SeatDTO> sold = ticketRepository.findSoldSeatsForFutureFunctions(room.getId(), LocalDateTime.now(clock));
        List<String> blocked = sold.stream()
                .filter(s -> seats.contains(new SeatPosition(s.rowNumber(), s.colNumber())))
                .sorted(Comparator.comparingInt(SeatDTO::rowNumber).thenComparingInt(SeatDTO::colNumber))
                .map(s -> "Fila " + s.rowNumber() + " Columna " + s.colNumber())
                .distinct()
                .toList();
        if (blocked.isEmpty()) {
            return;
        }
        if (blocked.size() == 1) {
            throw new IllegalStateException("No se puede inhabilitar la butaca " + blocked.get(0)
                    + ": tiene entradas vendidas para funciones futuras.");
        }
        String list;
        if (blocked.size() > 5) {
            list = String.join(", ", blocked.subList(0, 5)) + " y " + (blocked.size() - 5) + " más";
        } else {
            list = String.join(", ", blocked.subList(0, blocked.size() - 1)) + " y " + blocked.get(blocked.size() - 1);
        }
        throw new IllegalStateException("No se puede inhabilitar las butacas " + list
                + ": tienen entradas vendidas para funciones futuras.");
    }

    private void checkSoldSeatsFit(CinemaRoom room, int rows, int cols) {
        Integer maxRow = ticketRepository.findMaxSoldRow(room.getId());
        Integer maxCol = ticketRepository.findMaxSoldCol(room.getId());
        boolean rowsBad = maxRow != null && rows < maxRow;
        boolean colsBad = maxCol != null && cols < maxCol;
        if (!rowsBad && !colsBad) {
            return;
        }
        String where = (rowsBad ? "la fila " + maxRow : "")
                + (rowsBad && colsBad ? " y " : "")
                + (colsBad ? "la columna " + maxCol : "");
        throw new IllegalStateException("No se puede reducir «" + room.getName() + "» a " + rows + " filas x "
                + cols + " columnas: hay entradas vendidas en " + where + ".");
    }

    private String validate(CinemaRoom input) {
        if (input.getName() == null || input.getName().isBlank()) {
            throw new IllegalArgumentException("El nombre es obligatorio.");
        }
        String name = input.getName().trim();
        if (name.length() > MAX_NAME) {
            throw new IllegalArgumentException("El nombre no puede superar los 50 caracteres.");
        }
        if (input.getTotalRows() < 1 || input.getTotalRows() > MAX_ROWS) {
            throw new IllegalArgumentException("La cantidad de filas debe estar entre 1 y " + MAX_ROWS + ".");
        }
        if (input.getTotalCols() < 1 || input.getTotalCols() > MAX_COLS) {
            throw new IllegalArgumentException("La cantidad de columnas debe estar entre 1 y " + MAX_COLS + ".");
        }
        return name;
    }

    private IllegalStateException duplicate(String name) {
        return new IllegalStateException("Ya existe una sala con el nombre «" + name + "».");
    }
}
