package org.example.service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.example.model.CinemaFunction;
import org.example.model.CinemaRoom;
import org.example.dto.UserUpdateRequest;
import org.example.model.Movie;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.repository.CinemaFunctionRepository;
import org.example.repository.CinemaRoomRepository;
import org.example.repository.MovieRepository;
import org.example.repository.TicketRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/** Audit lines of transactional methods must only be emitted after a successful commit. */
@ExtendWith(MockitoExtension.class)
class AuditLogAfterCommitTest {

    @Mock CinemaRoomRepository roomRepository;
    @Mock CinemaFunctionRepository functionRepository;
    @Mock TicketRepository ticketRepository;
    @Mock MovieRepository movieRepository;
    @Mock CinemaFunctionService functionServiceMock;
    @Mock UserRepository userRepository;

    final Clock clock = Clock.fixed(LocalDateTime.of(2030, 5, 1, 20, 0).atZone(ZoneId.systemDefault()).toInstant(),
            ZoneId.systemDefault());
    final List<ListAppender<ILoggingEvent>> appenders = new ArrayList<>();
    final List<Logger> attached = new ArrayList<>();

    @BeforeEach
    void startTx() {
        TransactionSynchronizationManager.initSynchronization();
        lenient().when(movieRepository.save(any(Movie.class))).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void cleanup() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        for (int i = 0; i < attached.size(); i++) {
            ((ch.qos.logback.classic.Logger) attached.get(i)).detachAppender(appenders.get(i));
        }
    }

    private ListAppender<ILoggingEvent> capture(Class<?> type) {
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        Logger l = LoggerFactory.getLogger(type);
        ((ch.qos.logback.classic.Logger) l).addAppender(appender);
        appenders.add(appender);
        attached.add(l);
        return appender;
    }

    private void commit() {
        for (TransactionSynchronization s : new ArrayList<>(TransactionSynchronizationManager.getSynchronizations())) {
            s.afterCommit();
            s.afterCompletion(TransactionSynchronization.STATUS_COMMITTED);
        }
    }

    private void rollback() {
        for (TransactionSynchronization s : new ArrayList<>(TransactionSynchronizationManager.getSynchronizations())) {
            s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
        }
    }

    private void assertDeferredThenCommitted(ListAppender<ILoggingEvent> appender, Runnable action, String expected) {
        action.run();
        assertEquals(0, appender.list.size(), "no audit line before commit");
        rollback();
        assertEquals(0, appender.list.size(), "no audit line after rollback");
        commit();
        assertEquals(1, appender.list.size());
        assertEquals(Level.INFO, appender.list.get(0).getLevel());
        assertEquals(expected, appender.list.get(0).getFormattedMessage());
    }

    // ---- call sites ----

    @Test
    void deleteRoom() {
        var appender = capture(RoomService.class);
        var service = new RoomService(roomRepository, functionRepository, ticketRepository, clock);
        CinemaRoom r = new CinemaRoom("Sala 1", 8, 10);
        r.setId(1L);
        when(roomRepository.findById(1L)).thenReturn(Optional.of(r));
        when(ticketRepository.deleteByRoomId(1L)).thenReturn(12);
        when(functionRepository.deleteByRoomId(1L)).thenReturn(3);
        assertDeferredThenCommitted(appender, () -> service.deleteRoom(1L, 7L),
                "Admin 7 eliminó la sala 1 («Sala 1»): se eliminaron 3 funciones y 12 entradas vendidas");
    }

    @Test
    void deleteMovie() {
        var appender = capture(MovieService.class);
        var service = new MovieService(movieRepository, functionRepository, ticketRepository, clock, functionServiceMock);
        Movie m = new Movie("Dune", 166, "SciFi", "+13");
        when(movieRepository.findById(1L)).thenReturn(Optional.of(m));
        when(ticketRepository.deleteByMovieId(1L)).thenReturn(12);
        when(functionRepository.deleteByMovieId(1L)).thenReturn(3);
        assertDeferredThenCommitted(appender, () -> service.deleteMovie(1L, 7L),
                "Admin 7 eliminó la película 1 («Dune»): se eliminaron 3 funciones y 12 entradas vendidas");
    }

    @Test
    void updateMovie() {
        var appender = capture(MovieService.class);
        var service = new MovieService(movieRepository, functionRepository, ticketRepository, clock, functionServiceMock);
        Movie stored = new Movie("Dune", 120, "SciFi", "+13");
        stored.setId(1L);
        stored.setGenres(new ArrayList<>(List.of("SciFi")));
        when(movieRepository.findById(1L)).thenReturn(Optional.of(stored));
        Movie input = new Movie("Dune 2", 100, "unused", "ATP");
        input.setGenres(new ArrayList<>(List.of("Drama")));
        assertDeferredThenCommitted(appender, () -> service.updateMovie(1L, input, 7L),
                "Admin 7 editó la película 1: «Dune» -> «Dune 2», 120 -> 100 min");
    }

    @Test
    void updateUser() {
        var appender = capture(UserService.class);
        var service = new UserService(userRepository, new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder());
        User u = new User("Nombre Viejo", "a@a.com", "hash");
        u.setId(5L);
        when(userRepository.findById(5L)).thenReturn(Optional.of(u));
        when(userRepository.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        assertDeferredThenCommitted(appender,
                () -> service.update(5L, new UserUpdateRequest("Nombre Nuevo", "a@a.com", null, null), 7L),
                "Admin 7 editó el usuario 5: campos cambiados [name]");
    }

    @Test
    void deleteFunction() {
        var appender = capture(CinemaFunctionService.class);
        var service = new CinemaFunctionService(functionRepository, movieRepository, roomRepository, ticketRepository, clock);
        Movie m = new Movie("Dune", 120, "d", "ATP");
        m.setId(1L);
        CinemaRoom r = new CinemaRoom("Sala 1", 10, 10);
        r.setId(1L);
        CinemaFunction f = new CinemaFunction(m, r, LocalDateTime.of(2031, 1, 1, 18, 0), 100);
        when(functionRepository.findById(5L)).thenReturn(Optional.of(f));
        when(ticketRepository.deleteByFunctionId(5L)).thenReturn(4);
        assertDeferredThenCommitted(appender, () -> service.deleteFunction(5L, 9L),
                "Admin 9 eliminó la función 5 («Dune»): se eliminaron 4 entradas vendidas");
    }

    // ---- helper ----

    @Test
    void callbackFailureDoesNotPropagateAndLogsWarn() {
        var appender = capture(AuditLogAfterCommitTest.class);
        // info() fails inside the callback; every other call (warn) goes to the real logger
        Logger real = LoggerFactory.getLogger(AuditLogAfterCommitTest.class);
        Logger failing = (Logger) java.lang.reflect.Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{Logger.class}, (p, method, args) -> {
                    if (method.getName().equals("info")) {
                        throw new IllegalStateException("sink down");
                    }
                    return method.invoke(real, args);
                });
        AuditLog.info(failing, "Admin {} did {}", 1, "x");
        assertEquals(0, appender.list.size());
        assertDoesNotThrow(this::commit);
        assertEquals(1, appender.list.size());
        assertEquals(Level.WARN, appender.list.get(0).getLevel());
        assertNotNull(appender.list.get(0).getThrowableProxy());
        assertEquals("sink down", appender.list.get(0).getThrowableProxy().getMessage());
    }

    @Test
    void noTransactionLogsImmediately() {
        TransactionSynchronizationManager.clearSynchronization();
        var appender = capture(AuditLogAfterCommitTest.class);
        assertFalse(TransactionSynchronizationManager.isSynchronizationActive());
        AuditLog.info(LoggerFactory.getLogger(AuditLogAfterCommitTest.class), "Admin {} did {}", 1, "x");
        assertEquals(1, appender.list.size());
        assertEquals(Level.INFO, appender.list.get(0).getLevel());
        assertEquals("Admin 1 did x", appender.list.get(0).getFormattedMessage());
    }

    @Test
    void argumentsAreCapturedAtRegistrationTime() {
        var appender = capture(AuditLogAfterCommitTest.class);
        StringBuilder sb = new StringBuilder("before");
        AuditLog.info(LoggerFactory.getLogger(AuditLogAfterCommitTest.class), "v={}", sb.toString());
        sb.append("-after");
        commit();
        assertEquals("v=before", appender.list.get(0).getFormattedMessage());
    }
}
