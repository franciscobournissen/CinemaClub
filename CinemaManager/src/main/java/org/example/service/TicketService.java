package org.example.service;

import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.model.Ticket;
import org.example.model.User;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.TicketRepository;
import org.example.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class TicketService {

    private static final Logger log = LoggerFactory.getLogger(TicketService.class);

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final CinemaFunctionRepository functionRepository;
    private final CinemaRoomRepository roomRepository;
    private final Clock clock;

    public TicketService(TicketRepository ticketRepository, UserRepository userRepository, CinemaFunctionRepository functionRepository, CinemaRoomRepository roomRepository, Clock clock) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.functionRepository = functionRepository;
        this.roomRepository = roomRepository;
        this.clock = clock;
    }

    public Ticket buyTicket(Long userId, Long functionId, int row, int col) {

        String occupiedMsg = "¡Bloqueado! El asiento Fila " + row + " Columna " + col + " ya está ocupado para esta función.";
        // Una función que ya empezó (o terminó) no se puede comprar; gana sobre "asiento ocupado".
        // Si la función no existe se sigue con el orden de siempre (ocupado -> usuario -> función).
        functionRepository.findById(functionId).ifPresent(f -> {
            if (!f.getStartTime().isAfter(LocalDateTime.now(clock))) {
                throw new IllegalStateException("La función de «" + f.getMovie().getTitle() + "» ya comenzó ("
                        + f.getStartTime().format(DateTimeFormatter.ofPattern("dd/MM HH:mm"))
                        + "); no se pueden comprar entradas.");
            }
        });

        if (ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(functionId, row, col)) {
            throw new IllegalStateException(occupiedMsg);
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuario no encontrado"));

        CinemaFunction function = functionRepository.findById(functionId)
                .orElseThrow(() -> new IllegalArgumentException("Función no encontrada"));

        CinemaRoom room = function.getRoom();
        if (row < 1 || row > room.getTotalRows() || col < 1 || col > room.getTotalCols()) {
            throw new IllegalArgumentException("El asiento Fila " + row + " Columna " + col + " no existe en "
                    + room.getName() + " (" + room.getTotalRows() + " filas x " + room.getTotalCols() + " columnas).");
        }

        Ticket newTicket = new Ticket(user, function, row, col);
        try {
            return ticketRepository.saveAndFlush(newTicket);
        } catch (DataIntegrityViolationException e) {
            // Carrera: otro request vendió el mismo asiento entre el chequeo y el insert.
            // Se registra la causa real por si fuera otra violación de integridad distinta.
            log.warn("Violación de integridad al vender asiento (función {}, fila {}, col {}): {}",
                    functionId, row, col, e.getMostSpecificCause().getMessage());
            throw new IllegalStateException(occupiedMsg);
        }
    }

    public List<org.example.dto.TicketResponseDTO> getTicketsByUser(Long userId) {
        List<Ticket> rawTickets = ticketRepository.findByUserId(userId);

        return rawTickets.stream()
                .map(ticket -> new org.example.dto.TicketResponseDTO(
                        ticket.getId(),
                        ticket.getFunction().getMovie().getTitle(),
                        ticket.getFunction().getRoom().getName(),
                        ticket.getRowNumber(),
                        ticket.getColNumber(),
                        ticket.getPurchaseDate()
                ))
                .toList();
    }

    public org.example.dto.SalesSummaryDTO getSalesSummary() {

        List<org.example.dto.RoomOccupancyDTO> rooms = roomRepository.findAll().stream()
                .map(room -> {
                    int capacity = room.getTotalRows() * room.getTotalCols();
                    long functions = functionRepository.countByRoomId(room.getId());
                    long ticketsSold = ticketRepository.countByFunctionRoomId(room.getId());

                    return new org.example.dto.RoomOccupancyDTO(
                            room.getId(),
                            room.getName(),
                            capacity,
                            functions,
                            ticketsSold,
                            percentage(ticketsSold, capacity * functions)
                    );
                })
                .toList();

        long ticketsSold = ticketRepository.count();
        long totalSeats = rooms.stream()
                .mapToLong(room -> room.capacity() * room.functions())
                .sum();

        return new org.example.dto.SalesSummaryDTO(
                ticketsSold,
                ticketRepository.sumRevenue(),
                percentage(ticketsSold, totalSeats),
                rooms
        );
    }

    // Porcentaje con un decimal; 0 si no hay asientos (evita dividir por cero).
    private double percentage(long part, long total) {
        if (total == 0) {
            return 0;
        }
        return Math.round(part * 1000.0 / total) / 10.0;
    }
}