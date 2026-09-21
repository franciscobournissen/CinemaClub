package org.example.service;

import org.example.model.CinemaFunction;
import org.example.model.Ticket;
import org.example.model.User;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.TicketRepository;
import org.example.repository.UserRepository;
import org.springframework.stereotype.Service;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class TicketService {

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final CinemaFunctionRepository functionRepository;
    private final CinemaRoomRepository roomRepository;

    public TicketService(TicketRepository ticketRepository, UserRepository userRepository, CinemaFunctionRepository functionRepository, CinemaRoomRepository roomRepository) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.functionRepository = functionRepository;
        this.roomRepository = roomRepository;
    }

    public Ticket buyTicket(Long userId, Long functionId, int row, int col) {

        if (ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(functionId, row, col)) {
            throw new IllegalStateException("¡Bloqueado! El asiento Fila " + row + " Columna " + col + " ya está ocupado para esta función.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuario no encontrado"));

        CinemaFunction function = functionRepository.findById(functionId)
                .orElseThrow(() -> new IllegalArgumentException("Función no encontrada"));

        Ticket newTicket = new Ticket(user, function, row, col);
        return ticketRepository.save(newTicket);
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