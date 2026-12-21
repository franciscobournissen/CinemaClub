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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

        if (room.isSeatDisabled(row, col)) {
            throw new IllegalArgumentException("La butaca Fila " + row + " Columna " + col + " está fuera de servicio.");
        }

        Ticket newTicket = new Ticket(user, function, row, col, function.getPrice());
        try {
            return ticketRepository.saveAndFlush(newTicket);
        } catch (DataIntegrityViolationException e) {
            // Carrera: otro request vendió el mismo asiento entre el chequeo y el insert.
            // Se registra la causa real por si fuera otra violación de integridad distinta.
            log.warn("Violación de integridad al vender asiento (función {}, fila {}, col {}): {}",
                    functionId, row, col, e.getMostSpecificCause().getMessage());
            // The same exception also covers a foreign-key violation when the function (or the user) was deleted
            // after the checks above; reporting that as "seat taken" would mislead the client. This method is not
            // transactional, so these re-reads run on their own and see the committed state.
            if (functionRepository.findById(functionId).isEmpty()) {
                throw new IllegalArgumentException("Función no encontrada");
            }
            if (userRepository.findById(userId).isEmpty()) {
                throw new IllegalArgumentException("Usuario no encontrado");
            }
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
                        ticket.getPurchaseDate(),
                        ticket.getFunction().getId(),
                        ticket.getFunction().getStartTime(),
                        ticket.getFunction().getMovie().getPosterUrl()
                ))
                .toList();
    }

    public org.example.dto.SalesSummaryDTO getSalesSummary() {

        List<org.example.dto.RoomOccupancyDTO> rooms = roomRepository.findAll().stream()
                .map(room -> {
                    int capacity = room.getCapacity();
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
                rooms,
                topMovies(),
                dailySales(),
                upcomingFunctions()
        );
    }

    // Ingreso por película = precio ACTUAL de la función de cada ticket (igual que totalRevenue).
    private List<org.example.dto.MovieSalesDTO> topMovies() {
        return ticketRepository.findMovieSales().stream()
                .filter(m -> m.ticketsSold() > 0)
                .sorted(Comparator.comparingLong(org.example.dto.MovieSalesDTO::ticketsSold).reversed()
                        .thenComparing(Comparator.comparingLong(org.example.dto.MovieSalesDTO::revenue).reversed())
                        .thenComparing(org.example.dto.MovieSalesDTO::title))
                .limit(5)
                .toList();
    }

    // Últimos 7 días calendario incluyendo hoy, del más antiguo al más reciente, con ceros en días sin ventas.
    private List<org.example.dto.DailySalesDTO> dailySales() {
        LocalDate today = LocalDate.now(clock);
        LocalDate first = today.minusDays(6);
        Map<LocalDate, org.example.dto.DailySalesDTO> byDay = new HashMap<>();
        for (org.example.dto.DailySalesDTO d : ticketRepository.findDailySalesSince(first.atStartOfDay())) {
            byDay.merge(d.date(), d, (a, b) -> new org.example.dto.DailySalesDTO(
                    a.date(), a.ticketsSold() + b.ticketsSold(), a.revenue() + b.revenue()));
        }
        return first.datesUntil(today.plusDays(1))
                .map(day -> byDay.getOrDefault(day, new org.example.dto.DailySalesDTO(day, 0, 0)))
                .toList();
    }

    private List<org.example.dto.FunctionOccupancyDTO> upcomingFunctions() {
        List<CinemaFunction> next = functionRepository
                .findTop8ByStartTimeAfterOrderByStartTimeAsc(LocalDateTime.now(clock));
        if (next.isEmpty()) {
            return List.of();
        }
        Map<Long, Long> sold = new HashMap<>();
        ticketRepository.countByFunctionIds(next.stream().map(CinemaFunction::getId).toList())
                .forEach(c -> sold.put(c.functionId(), c.ticketsSold()));
        return next.stream()
                .map(f -> {
                    int capacity = f.getRoom().getCapacity();
                    long count = sold.getOrDefault(f.getId(), 0L);
                    return new org.example.dto.FunctionOccupancyDTO(f.getId(), f.getMovie().getTitle(),
                            f.getRoom().getName(), f.getStartTime(), capacity, count, percentage(count, capacity));
                })
                .toList();
    }

    // Porcentaje con un decimal; 0 si no hay asientos (evita dividir por cero).
    private double percentage(long part, long total) {
        if (total == 0) {
            return 0;
        }
        return Math.round(part * 1000.0 / total) / 10.0;
    }
}