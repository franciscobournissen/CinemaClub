package org.example.service;

import org.example.exception.TooManyLoginAttemptsException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class LoginAttemptServiceTest {

    /** Clock whose time only moves when the test says so. */
    static class MutableClock extends Clock {
        private volatile Instant now = Instant.parse("2025-01-01T12:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    private static final String IP = "10.0.0.1";
    private static final String EMAIL = "ana@example.com";

    private MutableClock clock;
    private LoginAttemptService service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock();
        service = new LoginAttemptService(clock, 5, 20, 15);
    }

    /** A failed login = an attempt that is begun and never marked as succeeded. */
    private void fail(String ip, String email) {
        service.begin(ip, email);
    }

    private TooManyLoginAttemptsException blocked(String ip, String email) {
        return assertThrows(TooManyLoginAttemptsException.class, () -> service.begin(ip, email));
    }

    @Test
    void fiveFailuresAreAllowedAndTheSixthAttemptIsBlocked() {
        for (int i = 0; i < 4; i++) {
            fail(IP, EMAIL);
        }
        assertDoesNotThrow(() -> fail(IP, EMAIL)); // the 5th failure is still evaluated
        TooManyLoginAttemptsException ex = blocked(IP, EMAIL);
        assertEquals(900, ex.getRetryAfterSeconds());
        assertEquals(15, ex.getRetryAfterMinutes());
        assertEquals("Demasiados intentos fallidos. Probá de nuevo en 15 minutos.", ex.getMessage());
    }

    @Test
    void blockedEvenWhenThePasswordWouldBeCorrectBecauseTheCheckHappensBeforeAnyPasswordWork() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        // begin() is the only gate and knows nothing about passwords: it rejects before any check.
        blocked(IP, EMAIL);
    }

    @Test
    void windowExpiryUnblocks() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        clock.advance(Duration.ofMinutes(15).minusMillis(1));
        blocked(IP, EMAIL);
        clock.advance(Duration.ofMillis(1));
        assertDoesNotThrow(() -> service.begin(IP, EMAIL));
    }

    @Test
    void windowSlidesFailuresLeaveOneByOne() {
        fail(IP, EMAIL);                       // t=0
        clock.advance(Duration.ofMinutes(5));
        fail(IP, EMAIL);                       // t=5
        fail(IP, EMAIL);                       // t=5
        clock.advance(Duration.ofMinutes(5));
        fail(IP, EMAIL);                       // t=10
        fail(IP, EMAIL);                       // t=10 -> 5 in window
        blocked(IP, EMAIL);
        clock.advance(Duration.ofMinutes(5));  // t=15: only the t=0 failure left
        fail(IP, EMAIL);                       // 5 again (4 + this one)
        blocked(IP, EMAIL);
        clock.advance(Duration.ofMinutes(5));  // t=20: both t=5 failures left
        fail(IP, EMAIL);
        fail(IP, EMAIL);
        blocked(IP, EMAIL);
    }

    @Test
    void retryAfterIsTimeUntilOldestFailureLeavesWindowRoundedUp() {
        fail(IP, EMAIL);                       // t=0
        clock.advance(Duration.ofMinutes(10));
        for (int i = 0; i < 4; i++) {
            fail(IP, EMAIL);                   // t=10
        }
        TooManyLoginAttemptsException ex = blocked(IP, EMAIL);
        assertEquals(300, ex.getRetryAfterSeconds());
        assertEquals(5, ex.getRetryAfterMinutes());

        clock.advance(Duration.ofSeconds(270)); // 30 s remaining
        ex = blocked(IP, EMAIL);
        assertEquals(30, ex.getRetryAfterSeconds());
        assertEquals(1, ex.getRetryAfterMinutes());
        assertEquals("Demasiados intentos fallidos. Probá de nuevo en 1 minuto.", ex.getMessage());

        clock.advance(Duration.ofMillis(29_500)); // 500 ms remaining: seconds and minutes are at least 1
        ex = blocked(IP, EMAIL);
        assertEquals(1, ex.getRetryAfterSeconds());
        assertEquals(1, ex.getRetryAfterMinutes());

        clock.advance(Duration.ofSeconds(60 + 1)); // 61 s over -> t=0 failure expired, 4 left
        assertDoesNotThrow(() -> service.begin(IP, EMAIL));
    }

    @Test
    void retryMinutesRoundUpPartialMinutes() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        clock.advance(Duration.ofSeconds(1)); // 899 s remaining -> 15 min
        TooManyLoginAttemptsException ex = blocked(IP, EMAIL);
        assertEquals(899, ex.getRetryAfterSeconds());
        assertEquals(15, ex.getRetryAfterMinutes());
        clock.advance(Duration.ofSeconds(839)); // 60 s remaining -> exactly 1 min
        ex = blocked(IP, EMAIL);
        assertEquals(60, ex.getRetryAfterSeconds());
        assertEquals(1, ex.getRetryAfterMinutes());
        clock.advance(Duration.ofSeconds(1)); // 59 s -> still 1 min
        assertEquals(1, blocked(IP, EMAIL).getRetryAfterMinutes());
    }

    @Test
    void blockedAttemptsDoNotExtendTheBlock() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        for (int minute = 1; minute <= 14; minute++) {
            clock.advance(Duration.ofMinutes(1));
            TooManyLoginAttemptsException ex = blocked(IP, EMAIL);
            assertEquals(Duration.ofMinutes(15 - minute).toSeconds(), ex.getRetryAfterSeconds());
        }
        clock.advance(Duration.ofMinutes(1));
        assertDoesNotThrow(() -> service.begin(IP, EMAIL));
    }

    @Test
    void successClearsOnlyTheAccountCounterNotTheIpCounter() {
        LoginAttemptService small = new LoginAttemptService(clock, 5, 6, 15);
        for (int i = 0; i < 4; i++) {
            small.begin(IP, EMAIL);            // 4 failures on account and ip
        }
        small.succeeded(small.begin(IP, EMAIL)); // successful login: account cleared, ip keeps 4
        // account counter is clear again: 5 more attempts on this account would be allowed...
        small.begin(IP, EMAIL);                // ip: 5
        small.begin(IP, EMAIL);                // ip: 6 -> ip limit reached
        TooManyLoginAttemptsException ex = assertThrows(TooManyLoginAttemptsException.class,
                () -> small.begin(IP, EMAIL));
        assertEquals(900, ex.getRetryAfterSeconds());
        // ...and the ip counter survived: another account of the same ip is blocked as well
        assertThrows(TooManyLoginAttemptsException.class, () -> small.begin(IP, "otra@example.com"));
    }

    @Test
    void successClearsTheAccountCounter() {
        for (int i = 0; i < 4; i++) {
            fail(IP, EMAIL);
        }
        service.succeeded(service.begin(IP, EMAIL));
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        blocked(IP, EMAIL);
    }

    @Test
    void successOnOneAccountDoesNotClearAnotherAccountOfTheSameIp() {
        for (int i = 0; i < 4; i++) {
            fail(IP, "b@example.com");
        }
        service.succeeded(service.begin(IP, EMAIL));
        fail(IP, "b@example.com");
        blocked(IP, "b@example.com");
    }

    @Test
    void emailIsNormalizedByCaseAndWhitespace() {
        fail(IP, "Ana@Example.com");
        fail(IP, "  ana@example.COM ");
        fail(IP, "ANA@EXAMPLE.COM");
        fail(IP, "ana@example.com\t");
        fail(IP, " Ana@example.com");
        blocked(IP, "ana@example.com");
        blocked(IP, "\tANA@example.com  ");
    }

    @Test
    void nullEmailIsTrackedAsEmptyEmail() {
        for (int i = 0; i < 5; i++) {
            fail(IP, null);
        }
        blocked(IP, null);
        blocked(IP, "  ");
    }

    @Test
    void differentAccountsHaveIndependentCounters() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        assertDoesNotThrow(() -> service.begin(IP, "otra@example.com"));
    }

    @Test
    void otherIpIsUnaffectedByAnAccountBlock() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        assertDoesNotThrow(() -> service.begin("10.0.0.2", EMAIL));
    }

    @Test
    void ipCapAppliesAcrossDifferentEmails() {
        for (int i = 0; i < 20; i++) {
            fail(IP, "user" + i + "@example.com");
        }
        TooManyLoginAttemptsException ex = blocked(IP, "brand-new@example.com");
        assertEquals(900, ex.getRetryAfterSeconds());
        assertDoesNotThrow(() -> service.begin("10.0.0.2", "brand-new@example.com"));
        clock.advance(Duration.ofMinutes(15));
        assertDoesNotThrow(() -> service.begin(IP, "brand-new@example.com"));
    }

    @Test
    void ipBlockReportsTheLongerOfTheTwoWaits() {
        LoginAttemptService s = new LoginAttemptService(clock, 2, 3, 15);
        s.begin(IP, "x@example.com");          // t=0: ip counter starts (oldest ip failure)
        clock.advance(Duration.ofMinutes(5));
        s.begin(IP, EMAIL);                    // t=5: account + ip
        s.begin(IP, EMAIL);                    // t=5: account full (2) and ip full (3)
        TooManyLoginAttemptsException ex = assertThrows(TooManyLoginAttemptsException.class,
                () -> s.begin(IP, EMAIL));
        // ip frees up in 10 min (t=0 failure), the account only in 15 min (t=5 failures): wait for both
        assertEquals(900, ex.getRetryAfterSeconds());
    }

    @Test
    void blockedByAccountDoesNotConsumeIpCapacity() {
        for (int i = 0; i < 5; i++) {
            fail(IP, EMAIL);
        }
        for (int i = 0; i < 100; i++) {
            blocked(IP, EMAIL);
        }
        // ip counter holds exactly the 5 real failures: 15 more distinct accounts, then blocked
        for (int i = 0; i < 15; i++) {
            fail(IP, "other" + i + "@example.com");
        }
        blocked(IP, "last@example.com");
    }

    @Test
    void blockedByIpDoesNotConsumeAccountCapacity() {
        LoginAttemptService s = new LoginAttemptService(clock, 5, 3, 15);
        for (int i = 0; i < 3; i++) {
            s.begin(IP, "u" + i + "@example.com");
        }
        for (int i = 0; i < 20; i++) {
            assertThrows(TooManyLoginAttemptsException.class, () -> s.begin(IP, EMAIL));
        }
        clock.advance(Duration.ofMinutes(15));
        for (int i = 0; i < 3; i++) {
            assertDoesNotThrow(() -> s.begin(IP, EMAIL)); // the account never accumulated the rejected ones
        }
    }

    @Test
    void abandonedAttemptIsNotCounted() {
        for (int i = 0; i < 4; i++) {
            fail(IP, EMAIL);
        }
        for (int i = 0; i < 10; i++) {
            service.abandoned(service.begin(IP, EMAIL)); // e.g. the database failed: not a wrong password
        }
        assertDoesNotThrow(() -> service.begin(IP, EMAIL)); // 5th failure
        blocked(IP, EMAIL);
    }

    @Test
    void expiredEntriesArePrunedOnAccess() {
        fail(IP, EMAIL);
        fail("10.0.0.2", "b@example.com");
        assertEquals(4, service.trackedKeys()); // 2 account keys + 2 ip keys
        clock.advance(Duration.ofMinutes(15));
        service.begin("10.0.0.3", "c@example.com");
        service.begin(IP, EMAIL);                // touching a key prunes its expired failures
        assertEquals(1, service.attemptsFor(IP, EMAIL));
        assertEquals(1, service.attemptsFor("10.0.0.3", "c@example.com"));
    }

    @Test
    void successDropsTheAccountKeyEntirely() {
        fail(IP, EMAIL);
        service.succeeded(service.begin(IP, EMAIL));
        assertEquals(0, service.attemptsFor(IP, EMAIL));
        assertEquals(1, service.trackedKeys()); // only the ip key remains (with its 1 failure)
    }

    @Test
    void hardCapDropsExpiredKeysFirst() {
        LoginAttemptService s = new LoginAttemptService(clock, 5, 20, 15, 10);
        for (int i = 0; i < 5; i++) {
            s.begin("10.0.1." + i, "u" + i + "@example.com"); // 5 account keys + 5 ip keys
        }
        clock.advance(Duration.ofMinutes(10));
        for (int i = 5; i < 10; i++) {
            s.begin("10.0.1." + i, "u" + i + "@example.com"); // fresh keys, still counted
        }
        assertEquals(20, s.trackedKeys()); // both stores (account, ip) are exactly at their cap of 10
        clock.advance(Duration.ofMinutes(6));                  // the first 5 expired, the second 5 not
        s.begin("10.0.2.1", "new@example.com");                // map full -> expired keys dropped first
        assertEquals(1, s.attemptsFor("10.0.1.7", "u7@example.com"), "fresh keys must survive");
        assertEquals(0, s.attemptsFor("10.0.1.1", "u1@example.com"), "expired keys must be gone");
        assertTrue(s.trackedKeys() <= 20);
    }

    @Test
    void hardCapEvictsOldestKeysWhenNothingHasExpired() {
        LoginAttemptService s = new LoginAttemptService(clock, 5, 20, 15, 10);
        for (int i = 0; i < 50; i++) {
            clock.advance(Duration.ofSeconds(1));
            s.begin("10.0.3." + i, "u" + i + "@example.com");
            assertTrue(s.trackedKeys() <= 20, "each store stays within the cap");
        }
        assertEquals(1, s.attemptsFor("10.0.3.49", "u49@example.com"), "newest key is kept");
        assertEquals(0, s.attemptsFor("10.0.3.0", "u0@example.com"), "oldest key was evicted");
    }

    @Test
    void parallelFailedAttemptsOnOneAccountNeverAdmitMoreThanTheLimit() throws Exception {
        int threads = 64;
        AtomicInteger admitted = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();
        runInParallel(threads, i -> {
            try {
                service.begin(IP, EMAIL);
                admitted.incrementAndGet();
            } catch (TooManyLoginAttemptsException e) {
                rejected.incrementAndGet();
            }
        });
        // Exactly the configured number of password checks may run; all the others are rejected up front.
        assertEquals(5, admitted.get());
        assertEquals(threads - 5, rejected.get());
        assertEquals(5, service.attemptsFor(IP, EMAIL));
    }

    @Test
    void parallelFailedAttemptsFromOneIpNeverAdmitMoreThanTheIpLimit() throws Exception {
        int threads = 100;
        AtomicInteger admitted = new AtomicInteger();
        runInParallel(threads, i -> {
            try {
                service.begin(IP, "user" + i + "@example.com");
                admitted.incrementAndGet();
            } catch (TooManyLoginAttemptsException ignored) {
                // rejected
            }
        });
        assertEquals(20, admitted.get());
    }

    private void runInParallel(int threads, java.util.function.IntConsumer task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        try {
            var futures = new java.util.ArrayList<java.util.concurrent.Future<?>>();
            for (int i = 0; i < threads; i++) {
                int n = i;
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    try {
                        go.await();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                    task.accept(n);
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            go.countDown();
            for (var f : futures) {
                f.get(30, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }
    }
}
