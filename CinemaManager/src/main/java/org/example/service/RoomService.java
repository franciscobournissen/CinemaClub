package org.example.service;

import org.example.model.CinemaRoom;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.TicketRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class RoomService {

    static final int MAX_ROWS = 30;
    static final int MAX_COLS = 40;
    static final int MAX_NAME = 50;

    private final CinemaRoomRepository roomRepository;
    private final CinemaFunctionRepository functionRepository;
    private final TicketRepository ticketRepository;

    public RoomService(CinemaRoomRepository roomRepository, CinemaFunctionRepository functionRepository,
                       TicketRepository ticketRepository) {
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
        return roomRepository.save(new CinemaRoom(name, input.getTotalRows(), input.getTotalCols()));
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
        room.setName(name);
        room.setTotalRows(rows);
        room.setTotalCols(cols);
        return Optional.of(roomRepository.save(room));
    }

    @Transactional
    public Optional<CinemaRoom> deleteRoom(Long id) {
        Optional<CinemaRoom> room = roomRepository.findById(id);
        if (room.isPresent()) {
            long functions = functionRepository.countByRoomId(id);
            if (functions > 0) {
                throw new IllegalStateException("No se puede eliminar «" + room.get().getName()
                        + "»: tiene " + functions + (functions == 1 ? " función programada" : " funciones programadas")
                        + ". Eliminá o reprogramá sus funciones primero.");
            }
            roomRepository.deleteById(id);
        }
        return room;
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
