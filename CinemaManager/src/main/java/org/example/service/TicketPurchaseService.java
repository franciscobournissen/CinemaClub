package org.example.service;

import org.example.dto.PurchaseResponseDTO;
import org.example.dto.PurchasedSeatDTO;
import org.example.dto.SeatDTO;
import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.model.Ticket;
import org.example.model.User;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.TicketRepository;
import org.example.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Atomic multi-seat purchase: every seat of the request is saved in one transaction, or none is.
 * Kept apart from {@link TicketService}, whose single-seat flow is deliberately not transactional.
 */
@Service
public class TicketPurchaseService {

    private static final Logger log = LoggerFactory.getLogger(TicketPurchaseService.class);

    private static final Comparator<SeatDTO> BY_ROW_COL =
            Comparator.comparingInt(SeatDTO::rowNumber).thenComparingInt(SeatDTO::colNumber);

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final CinemaFunctionRepository functionRepository;
    private final Clock clock;
    private final TransactionTemplate transactionTemplate;

    public TicketPurchaseService(TicketRepository ticketRepository, UserRepository userRepository,
                                 CinemaFunctionRepository functionRepository, Clock clock,
                                 PlatformTransactionManager transactionManager) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.functionRepository = functionRepository;
        this.clock = clock;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    public PurchaseResponseDTO buyMany(Long userId, Long functionId, List<SeatDTO> requestedSeats) {
        if (requestedSeats == null || requestedSeats.isEmpty() || requestedSeats.contains(null)) {
            throw new IllegalArgumentException("Elegí al menos un asiento.");
        }
        if (new HashSet<>(requestedSeats).size() != requestedSeats.size()) {
            throw new IllegalArgumentException("Hay asientos repetidos en la selección.");
        }

        List<Ticket> saved;
        try {
            saved = transactionTemplate.execute(status -> validateAndSave(userId, functionId, requestedSeats));
        } catch (DataIntegrityViolationException e) {
            // Caught outside the transaction (already rolled back), so these re-reads see committed state.
            log.warn("Violación de integridad al vender asientos (función {}, {} asientos): {}",
                    functionId, requestedSeats.size(), e.getMostSpecificCause().getMessage());
            if (functionRepository.findById(functionId).isEmpty()) {
                throw new IllegalArgumentException("Función no encontrada");
            }
            if (userRepository.findById(userId).isEmpty()) {
                throw new IllegalArgumentException("Usuario no encontrado");
            }
            throw new IllegalStateException("¡Bloqueado! Alguno de los asientos elegidos acaba de ser ocupado "
                    + "por otra persona. Actualizá el mapa y elegí de nuevo.");
        }

        List<PurchasedSeatDTO> tickets = saved.stream()
                .sorted(Comparator.comparingInt(Ticket::getRowNumber).thenComparingInt(Ticket::getColNumber))
                .map(t -> new PurchasedSeatDTO(t.getId(), t.getRowNumber(), t.getColNumber(), t.getPricePaid()))
                .toList();
        int total = tickets.stream().mapToInt(PurchasedSeatDTO::pricePaid).sum();
        log.info("Cliente {} compró {} entradas de la función {} por un total de {}",
                userId, tickets.size(), functionId, total);
        return new PurchaseResponseDTO(tickets, total);
    }

    private List<Ticket> validateAndSave(Long userId, Long functionId, List<SeatDTO> requestedSeats) {
        functionRepository.findById(functionId).ifPresent(f -> {
            if (!f.getStartTime().isAfter(LocalDateTime.now(clock))) {
                throw new IllegalStateException("La función de «" + f.getMovie().getTitle() + "» ya comenzó ("
                        + f.getStartTime().format(DateTimeFormatter.ofPattern("dd/MM HH:mm"))
                        + "); no se pueden comprar entradas.");
            }
        });

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuario no encontrado"));
        CinemaFunction function = functionRepository.findById(functionId)
                .orElseThrow(() -> new IllegalArgumentException("Función no encontrada"));

        CinemaRoom room = function.getRoom();
        for (SeatDTO seat : requestedSeats) {
            int row = seat.rowNumber();
            int col = seat.colNumber();
            if (row < 1 || row > room.getTotalRows() || col < 1 || col > room.getTotalCols()) {
                throw new IllegalArgumentException("El asiento Fila " + row + " Columna " + col + " no existe en "
                        + room.getName() + " (" + room.getTotalRows() + " filas x " + room.getTotalCols() + " columnas).");
            }
            if (room.isSeatDisabled(row, col)) {
                throw new IllegalArgumentException("La butaca Fila " + row + " Columna " + col + " está fuera de servicio.");
            }
        }

        Set<SeatDTO> occupied = new HashSet<>(ticketRepository.findOccupiedSeats(functionId));
        List<SeatDTO> taken = requestedSeats.stream().filter(occupied::contains).sorted(BY_ROW_COL).toList();
        if (taken.size() == 1) {
            SeatDTO s = taken.get(0);
            throw new IllegalStateException("¡Bloqueado! El asiento Fila " + s.rowNumber() + " Columna "
                    + s.colNumber() + " ya está ocupado para esta función.");
        }
        if (taken.size() > 1) {
            throw new IllegalStateException("¡Bloqueado! Los asientos " + taken.stream()
                    .map(s -> "Fila " + s.rowNumber() + " Columna " + s.colNumber())
                    .collect(Collectors.joining(", ")) + " ya están ocupados para esta función.");
        }

        List<Ticket> tickets = requestedSeats.stream().sorted(BY_ROW_COL)
                .map(s -> new Ticket(user, function, s.rowNumber(), s.colNumber(), function.getPrice()))
                .toList();
        return ticketRepository.saveAllAndFlush(tickets);
    }
}
