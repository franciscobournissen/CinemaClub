package org.example.service;

import org.example.model.*;
import org.example.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.*;
import java.util.List;
import java.util.Optional;
import org.example.dto.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TicketServiceTest {

    @Mock TicketRepository ticketRepository;
    @Mock UserRepository userRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock CinemaRoomRepository roomRepository;

    TicketService service;
    User user = new User("Ana", "ana@example.com", "h");
    CinemaFunction function;
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 20, 19, 0);
    final Clock clock = Clock.fixed(NOW.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

    @BeforeEach
    void setUp() {
        service = new TicketService(ticketRepository, userRepository, functionRepository, roomRepository, clock);
        CinemaRoom room = new CinemaRoom("Sala A", 10, 8);
        function = new CinemaFunction(new Movie("Dune", 166, "SciFi", "+13"), room, NOW.plusHours(1), 100);
    }

    private void lookupsOk() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
    }

    @Test
    void storesFunctionPriceAsPricePaid() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        service.buyTicket(1L, 2L, 3, 4);
        var captor = org.mockito.ArgumentCaptor.forClass(Ticket.class);
        verify(ticketRepository).saveAndFlush(captor.capture());
        assertEquals(100, captor.getValue().getPricePaid());
    }

    @Test
    void pricePaidDoesNotChangeWhenFunctionPriceChanges() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        Ticket t = service.buyTicket(1L, 2L, 3, 4);
        function.setPrice(9999);
        assertEquals(100, t.getPricePaid());
    }

    @Test
    void myTicketsCarryTheFunctionShowtimeAndThePoster() {
        function.getMovie().setPosterUrl("https://image.tmdb.org/t/p/w342/dune.jpg");
        org.springframework.test.util.ReflectionTestUtils.setField(function, "id", 7L);
        Ticket t = new Ticket(user, function, 3, 4, 100);
        t.setPurchaseDate(NOW.minusDays(2));
        when(ticketRepository.findByUserId(1L)).thenReturn(List.of(t));

        TicketResponseDTO dto = service.getTicketsByUser(1L).get(0);

        assertEquals(7L, dto.functionId());
        assertEquals(NOW.plusHours(1), dto.functionStartTime());
        assertEquals("https://image.tmdb.org/t/p/w342/dune.jpg", dto.posterUrl());
        // The fields that were already there keep their meaning.
        assertEquals("Dune", dto.movieTitle());
        assertEquals("Sala A", dto.roomName());
        assertEquals(3, dto.rowNumber());
        assertEquals(4, dto.colNumber());
        assertEquals(NOW.minusDays(2), dto.purchaseDate());
    }

    @Test
    void myTicketsHaveANullPosterWhenTheMovieHasNone() {
        Ticket t = new Ticket(user, function, 1, 1, 100);
        when(ticketRepository.findByUserId(1L)).thenReturn(List.of(t));

        assertNull(service.getTicketsByUser(1L).get(0).posterUrl());
    }

    @Test
    void revenueQueriesUseSnapshotWithFallback() throws Exception {
        for (String m : new String[]{"sumRevenue", "findMovieSales", "findDailySalesSince"}) {
            var method = java.util.Arrays.stream(TicketRepository.class.getMethods())
                    .filter(x -> x.getName().equals(m)).findFirst().orElseThrow();
            String q = method.getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
            assertTrue(q.contains("COALESCE(t.pricePaid,"), m);
        }
    }

    @Test
    void buysFreeSeat() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        Ticket t = service.buyTicket(1L, 2L, 3, 4);
        assertEquals(3, t.getRowNumber());
        assertEquals(4, t.getColNumber());
        assertSame(user, t.getUser());
    }

    @Test
    void occupiedSeatIsConflict() {
        when(ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(2L, 3, 4)).thenReturn(true);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void raceOnUniqueConstraintIsTranslatedToSeatMessage() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenThrow(new DataIntegrityViolationException("uk"));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("¡Bloqueado! El asiento Fila 3 Columna 4 ya está ocupado para esta función.", ex.getMessage());
    }

    @Test
    void raceWithDeletedFunctionIsNotReportedAsOccupiedSeat() {
        // The function is deleted between the checks and the insert: the FK violation must not read "seat taken".
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L))
                .thenReturn(Optional.of(function), Optional.of(function), Optional.empty());
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenThrow(new DataIntegrityViolationException("fk"));
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("Función no encontrada", ex.getMessage());
    }

    @Test
    void raceWithDeletedUserIsNotReportedAsOccupiedSeat() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user), Optional.empty());
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenThrow(new DataIntegrityViolationException("fk"));
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("Usuario no encontrado", ex.getMessage());
    }

    @Test
    void unknownUserAndFunctionKeepMessages() {
        when(userRepository.findById(1L)).thenReturn(Optional.empty());
        assertEquals("Usuario no encontrado",
                assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4)).getMessage());

        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(functionRepository.findById(2L)).thenReturn(Optional.empty());
        assertEquals("Función no encontrada",
                assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4)).getMessage());
    }

    private void assertOutOfRange(int row, int col) {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> service.buyTicket(1L, 2L, row, col));
        assertEquals("El asiento Fila " + row + " Columna " + col + " no existe en Sala A (10 filas x 8 columnas).",
                ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test void rowZeroRejected() { lookupsOk(); assertOutOfRange(0, 1); }
    @Test void rowAboveTotalRejected() { lookupsOk(); assertOutOfRange(11, 1); }
    @Test void colZeroRejected() { lookupsOk(); assertOutOfRange(1, 0); }
    @Test void colAboveTotalRejected() { lookupsOk(); assertOutOfRange(1, 9); }

    @Test
    void boundaryValuesAccepted() {
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        assertEquals(10, service.buyTicket(1L, 2L, 10, 8).getRowNumber());
        assertEquals(1, service.buyTicket(1L, 2L, 1, 1).getColNumber());
    }

    private void startAt(LocalDateTime start) {
        function.setStartTime(start);
        when(functionRepository.findById(2L)).thenReturn(Optional.of(function));
    }

    @Test
    void startedFunctionIsBlocked() {
        startAt(NOW.minusHours(1));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (20/12 18:00); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void exactlyAtStartTimeIsBlocked() {
        startAt(NOW);
        function.setStartTime(NOW);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (20/12 19:00); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void oneMinuteBeforeStartIsAllowed() {
        lookupsOk();
        function.setStartTime(NOW.plusMinutes(1));
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        assertEquals(3, service.buyTicket(1L, 2L, 3, 4).getRowNumber());
    }

    @Test
    void farPastFunctionIsBlocked() {
        startAt(LocalDateTime.of(2020, 1, 5, 9, 5));
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La función de «Dune» ya comenzó (05/01 09:05); no se pueden comprar entradas.", ex.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void startedMessageWinsOverOccupiedSeat() {
        startAt(NOW.minusHours(2));
        lenient().when(ticketRepository.existsByFunctionIdAndRowNumberAndColNumber(2L, 3, 4)).thenReturn(true);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertTrue(ex.getMessage().startsWith("La función de «Dune» ya comenzó (20/12 17:00)"));
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    // ---- getSalesSummary ----

    private SalesSummaryDTO summary() {
        return service.getSalesSummary();
    }

    private static MovieSalesDTO ms(long id, String title, long sold, long rev) {
        return new MovieSalesDTO(id, title, sold, rev);
    }

    @Test
    void existingSummaryFieldsUnchanged() {
        CinemaRoom room = new CinemaRoom("Sala A", 10, 8);
        room.setId(5L);
        when(roomRepository.findAll()).thenReturn(List.of(room));
        when(functionRepository.countByRoomId(5L)).thenReturn(2L);
        when(ticketRepository.countByFunctionRoomId(5L)).thenReturn(16L);
        when(ticketRepository.count()).thenReturn(16L);
        when(ticketRepository.sumRevenue()).thenReturn(1600L);
        SalesSummaryDTO s = summary();
        assertEquals(16, s.ticketsSold());
        assertEquals(1600, s.totalRevenue());
        assertEquals(10.0, s.averageOccupancy());
        assertEquals(1, s.rooms().size());
        assertEquals(10.0, s.rooms().get(0).occupancy());
        assertTrue(s.topMovies().isEmpty());
        assertTrue(s.upcomingFunctions().isEmpty());
        assertEquals(7, s.dailySales().size());
        verify(ticketRepository, never()).countByFunctionIds(any());
    }

    @Test
    void topMoviesOrderedLimitedAndTieBroken() {
        when(ticketRepository.findMovieSales()).thenReturn(List.of(
                ms(1, "Zeta", 5, 500), ms(2, "Beta", 5, 900), ms(3, "Alpha", 5, 500),
                ms(4, "Top", 9, 100), ms(5, "E", 1, 10), ms(6, "F", 2, 10),
                ms(7, "Empty", 0, 0), ms(8, "G", 3, 10)));
        List<MovieSalesDTO> top = summary().topMovies();
        assertEquals(List.of("Top", "Beta", "Alpha", "Zeta", "G"), top.stream().map(MovieSalesDTO::title).toList());
    }

    @Test
    void topMoviesExcludesMoviesWithoutSales() {
        when(ticketRepository.findMovieSales()).thenReturn(List.of(ms(1, "A", 0, 0), ms(2, "B", 1, 50)));
        assertEquals(List.of(2L), summary().topMovies().stream().map(MovieSalesDTO::movieId).toList());
    }

    @Test
    void dailySalesHasSevenDaysOldestFirstZeroFilled() {
        LocalDate today = NOW.toLocalDate();
        when(ticketRepository.findDailySalesSince(any())).thenReturn(List.of(
                new DailySalesDTO(today, 3, 300), new DailySalesDTO(today.minusDays(6), 1, 100)));
        List<DailySalesDTO> days = summary().dailySales();
        assertEquals(7, days.size());
        assertEquals(new DailySalesDTO(today.minusDays(6), 1, 100), days.get(0));
        assertEquals(new DailySalesDTO(today.minusDays(3), 0, 0), days.get(3));
        assertEquals(new DailySalesDTO(today, 3, 300), days.get(6));
    }

    @Test
    void dailySalesWindowStartsAtMidnightSixDaysAgo() {
        LocalDateTime justAfterMidnight = LocalDateTime.of(2026, 12, 21, 0, 0, 1);
        TicketService s = new TicketService(ticketRepository, userRepository, functionRepository, roomRepository,
                Clock.fixed(justAfterMidnight.atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault()));
        List<DailySalesDTO> days = s.getSalesSummary().dailySales();
        assertEquals(LocalDate.of(2026, 12, 15), days.get(0).date());
        assertEquals(LocalDate.of(2026, 12, 21), days.get(6).date());
        verify(ticketRepository).findDailySalesSince(LocalDateTime.of(2026, 12, 15, 0, 0));
    }

    private CinemaFunction fn(long id, String title, String room, int rows, int cols, LocalDateTime start) {
        CinemaFunction f = new CinemaFunction(new Movie(title, 100, "G", "TP"), new CinemaRoom(room, rows, cols), start, 100);
        f.setId(id);
        return f;
    }

    @Test
    void upcomingFunctionsOccupancyRoundingAndZeroCapacity() {
        CinemaFunction a = fn(1, "Dune", "Sala A", 10, 8, NOW.plusHours(1));
        CinemaFunction b = fn(2, "Alien", "Sala B", 3, 1, NOW.plusHours(2));
        CinemaFunction c = fn(3, "Zero", "Sala C", 0, 0, NOW.plusHours(3));
        when(functionRepository.findTop8ByStartTimeAfterOrderByStartTimeAsc(NOW)).thenReturn(List.of(a, b, c));
        when(ticketRepository.countByFunctionIds(List.of(1L, 2L, 3L))).thenReturn(List.of(
                new FunctionTicketCount(1L, 20), new FunctionTicketCount(2L, 1)));
        List<FunctionOccupancyDTO> up = summary().upcomingFunctions();
        assertEquals(new FunctionOccupancyDTO(1L, "Dune", "Sala A", NOW.plusHours(1), 80, 20, 25.0), up.get(0));
        assertEquals(new FunctionOccupancyDTO(2L, "Alien", "Sala B", NOW.plusHours(2), 3, 1, 33.3), up.get(1));
        assertEquals(new FunctionOccupancyDTO(3L, "Zero", "Sala C", NOW.plusHours(3), 0, 0, 0.0), up.get(2));
        verify(ticketRepository, times(1)).countByFunctionIds(any());
    }

    // ---- disabled seats ----

    @Test
    void buyRejectsDisabledSeat() {
        function.getRoom().replaceDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new SeatPosition(3, 4))));
        lookupsOk();
        var e = assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 3, 4));
        assertEquals("La butaca Fila 3 Columna 4 está fuera de servicio.", e.getMessage());
        verify(ticketRepository, never()).saveAndFlush(any());
    }

    @Test
    void buyEnabledSeatStillWorksWhenOthersDisabled() {
        function.getRoom().replaceDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new SeatPosition(3, 4))));
        lookupsOk();
        when(ticketRepository.saveAndFlush(any(Ticket.class))).thenAnswer(i -> i.getArgument(0));
        assertEquals(5, service.buyTicket(1L, 2L, 3, 5).getColNumber());
    }

    @Test
    void outOfBoundsStillWinsOverDisabled() {
        lookupsOk();
        var e = assertThrows(IllegalArgumentException.class, () -> service.buyTicket(1L, 2L, 11, 1));
        assertTrue(e.getMessage().contains("no existe en Sala A"));
    }

    @Test
    void summaryUsesReducedCapacity() {
        CinemaRoom room = new CinemaRoom("Sala A", 10, 8);
        room.setId(5L);
        room.replaceDisabledSeats(new java.util.HashSet<>(java.util.Set.of(
                new SeatPosition(1, 1), new SeatPosition(1, 2), new SeatPosition(10, 8), new SeatPosition(10, 7))));
        when(roomRepository.findAll()).thenReturn(List.of(room));
        when(functionRepository.countByRoomId(5L)).thenReturn(2L);
        when(ticketRepository.countByFunctionRoomId(5L)).thenReturn(19L);
        when(ticketRepository.count()).thenReturn(19L);
        SalesSummaryDTO s = summary();
        assertEquals(76, s.rooms().get(0).capacity());
        assertEquals(12.5, s.rooms().get(0).occupancy());
        assertEquals(12.5, s.averageOccupancy());
    }

    @Test
    void upcomingFunctionCapacityIsReduced() {
        CinemaFunction a = fn(1, "Dune", "Sala A", 10, 8, NOW.plusHours(1));
        a.getRoom().replaceDisabledSeats(new java.util.HashSet<>(java.util.Set.of(new SeatPosition(1, 1), new SeatPosition(1, 2))));
        when(functionRepository.findTop8ByStartTimeAfterOrderByStartTimeAsc(NOW)).thenReturn(List.of(a));
        when(ticketRepository.countByFunctionIds(List.of(1L))).thenReturn(List.of(new FunctionTicketCount(1L, 39)));
        assertEquals(new FunctionOccupancyDTO(1L, "Dune", "Sala A", NOW.plusHours(1), 78, 39, 50.0), summary().upcomingFunctions().get(0));
    }
}
