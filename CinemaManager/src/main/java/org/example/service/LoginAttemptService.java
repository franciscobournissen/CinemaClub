package org.example.service;

import org.example.exception.TooManyLoginAttemptsException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory brute-force protection for the login endpoint (single instance only).
 *
 * <p>Two sliding windows of failed logins: per (client IP + normalized email) and per client IP.
 * A failure stops counting once it is older than the window. When a window is full, further attempts
 * are rejected before the password is checked, and rejected attempts are not recorded, so they never
 * extend the block.
 *
 * <p>To stay correct under concurrency every attempt is <em>reserved</em> atomically in {@link #begin}
 * (check + record in one step per key), so a burst of parallel requests can never get more password
 * checks than the limit allows. The reservation counts as a failure unless the caller reports
 * {@link #succeeded} (login ok) or {@link #abandoned} (the attempt failed for a reason other than wrong
 * credentials, so it must not count).
 *
 * <p>Memory: each key holds at most "max failures" timestamps. Expired timestamps are pruned whenever a
 * key is touched, and keys that become empty are removed. Each store is also capped (default 10,000 keys):
 * when a new key would exceed the cap, all expired keys are dropped first and, only if that is not enough,
 * the keys with the oldest failures are evicted.
 */
@Service
public class LoginAttemptService {

    static final int DEFAULT_MAX_KEYS = 10_000;

    /** Handle for one reserved attempt; pass it back to {@link #succeeded} or {@link #abandoned}. */
    public record Attempt(String ip, AccountKey account, Instant at) {
    }

    record AccountKey(String ip, String email) {
    }

    private final Clock clock;
    private final int maxFailuresPerAccount;
    private final int maxFailuresPerIp;
    private final Duration window;
    private final int maxKeys;

    private final Map<AccountKey, ArrayDeque<Instant>> byAccount = new ConcurrentHashMap<>();
    private final Map<String, ArrayDeque<Instant>> byIp = new ConcurrentHashMap<>();

    @Autowired
    public LoginAttemptService(Clock clock,
                               @Value("${app.login.max-failures-per-account:5}") int maxFailuresPerAccount,
                               @Value("${app.login.max-failures-per-ip:20}") int maxFailuresPerIp,
                               @Value("${app.login.window-minutes:15}") long windowMinutes) {
        this(clock, maxFailuresPerAccount, maxFailuresPerIp, windowMinutes, DEFAULT_MAX_KEYS);
    }

    LoginAttemptService(Clock clock, int maxFailuresPerAccount, int maxFailuresPerIp, long windowMinutes, int maxKeys) {
        this.clock = clock;
        this.maxFailuresPerAccount = Math.max(1, maxFailuresPerAccount);
        this.maxFailuresPerIp = Math.max(1, maxFailuresPerIp);
        this.window = Duration.ofMinutes(Math.max(1, windowMinutes));
        this.maxKeys = Math.max(1, maxKeys);
    }

    /**
     * Gate for a login attempt: rejects it when a limit is reached, otherwise reserves it (counted as a
     * failure until {@link #succeeded}).
     *
     * @throws TooManyLoginAttemptsException when the IP or the (IP, email) limit is reached
     */
    public Attempt begin(String ip, String email) {
        String ipKey = ip == null ? "unknown" : ip;
        AccountKey accountKey = new AccountKey(ipKey, normalize(email));
        Instant now = clock.instant();

        long ipWait = acquire(byIp, ipKey, maxFailuresPerIp, now);
        if (ipWait > 0) {
            // Report the longer wait so the client is not told to retry just to be rejected again.
            throw tooMany(Math.max(ipWait, peek(byAccount, accountKey, maxFailuresPerAccount, now)));
        }
        long accountWait = acquire(byAccount, accountKey, maxFailuresPerAccount, now);
        if (accountWait > 0) {
            release(byIp, ipKey, now); // the rejected attempt must not use up ip capacity
            throw tooMany(accountWait);
        }
        return new Attempt(ipKey, accountKey, now);
    }

    /** Successful login: clears the (IP + email) counter only; the per-IP counter keeps its failures. */
    public void succeeded(Attempt attempt) {
        byAccount.remove(attempt.account());
        release(byIp, attempt.ip(), attempt.at());
    }

    /** The attempt did not end in wrong credentials (e.g. internal error): it does not count. */
    public void abandoned(Attempt attempt) {
        release(byAccount, attempt.account(), attempt.at());
        release(byIp, attempt.ip(), attempt.at());
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static TooManyLoginAttemptsException tooMany(long waitMillis) {
        return new TooManyLoginAttemptsException(Math.max(1, (waitMillis + 999) / 1000));
    }

    /** Returns 0 after recording an attempt for {@code key}, or the millis to wait when the key is full. */
    private <K> long acquire(Map<K, ArrayDeque<Instant>> store, K key, int max, Instant now) {
        if (!store.containsKey(key) && store.size() >= maxKeys) {
            makeRoom(store, now);
        }
        long[] wait = {0};
        store.compute(key, (k, failures) -> {
            ArrayDeque<Instant> deque = failures == null ? new ArrayDeque<>() : failures;
            prune(deque, now);
            if (deque.size() >= max) {
                wait[0] = waitMillis(deque, now);
                return deque; // full, therefore non-empty
            }
            deque.addLast(now);
            return deque;
        });
        return wait[0];
    }

    /** Millis until {@code key} has room again, or 0 if it already has; never records anything. */
    private <K> long peek(Map<K, ArrayDeque<Instant>> store, K key, int max, Instant now) {
        long[] wait = {0};
        store.computeIfPresent(key, (k, failures) -> {
            prune(failures, now);
            if (failures.size() >= max) {
                wait[0] = waitMillis(failures, now);
            }
            return failures.isEmpty() ? null : failures;
        });
        return wait[0];
    }

    private <K> void release(Map<K, ArrayDeque<Instant>> store, K key, Instant reserved) {
        store.computeIfPresent(key, (k, failures) -> {
            failures.removeLastOccurrence(reserved);
            return failures.isEmpty() ? null : failures;
        });
    }

    private long waitMillis(ArrayDeque<Instant> failures, Instant now) {
        return Math.max(1, Duration.between(now, failures.peekFirst().plus(window)).toMillis());
    }

    private void prune(ArrayDeque<Instant> failures, Instant now) {
        Instant limit = now.minus(window);
        while (!failures.isEmpty() && !failures.peekFirst().isAfter(limit)) {
            failures.removeFirst();
        }
    }

    /** Frees space in a full store: expired keys first, then (only if still full) the oldest keys. */
    private <K> void makeRoom(Map<K, ArrayDeque<Instant>> store, Instant now) {
        for (K key : new ArrayList<>(store.keySet())) {
            store.computeIfPresent(key, (k, failures) -> {
                prune(failures, now);
                return failures.isEmpty() ? null : failures;
            });
        }
        if (store.size() < maxKeys) {
            return;
        }
        List<Map.Entry<K, Instant>> byAge = new ArrayList<>();
        for (K key : new ArrayList<>(store.keySet())) {
            store.computeIfPresent(key, (k, failures) -> { // reads under the per-key lock held by compute
                byAge.add(Map.entry(k, failures.peekFirst()));
                return failures;
            });
        }
        byAge.sort(Map.Entry.comparingByValue(Comparator.naturalOrder()));
        for (Map.Entry<K, Instant> e : byAge) {
            if (store.size() < maxKeys) {
                break;
            }
            store.remove(e.getKey());
        }
    }

    /** Number of keys currently tracked across both stores (for tests and monitoring). */
    int trackedKeys() {
        return byAccount.size() + byIp.size();
    }

    /** Failures currently counted for an (IP, email) pair, after pruning expired ones (for tests). */
    int attemptsFor(String ip, String email) {
        AccountKey key = new AccountKey(ip, normalize(email));
        int[] count = {0};
        byAccount.computeIfPresent(key, (k, failures) -> {
            prune(failures, clock.instant());
            count[0] = failures.size();
            return failures.isEmpty() ? null : failures;
        });
        return count[0];
    }
}
