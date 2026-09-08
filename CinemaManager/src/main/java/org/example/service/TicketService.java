package org.example.service;

import org.example.model.CinemaFunction;
import org.example.model.Ticket;
import org.example.model.User;
import org.example.repository.CinemaFunctionRepository;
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

    public TicketService(TicketRepository ticketRepository, UserRepository userRepository, CinemaFunctionRepository functionRepository) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.functionRepository = functionRepository;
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
}