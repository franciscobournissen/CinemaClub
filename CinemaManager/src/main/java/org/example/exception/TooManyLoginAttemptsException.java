package org.example.exception;

/** Thrown when a login attempt is rejected by the brute-force protection; mapped to HTTP 429. */
public class TooManyLoginAttemptsException extends RuntimeException {

    private final long retryAfterSeconds;

    public TooManyLoginAttemptsException(long retryAfterSeconds) {
        super(buildMessage(minutesFor(retryAfterSeconds)));
        this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
    }

    /** Seconds until a new attempt may be made (value of the Retry-After header); at least 1. */
    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }

    /** Remaining wait rounded up to whole minutes; at least 1. */
    public long getRetryAfterMinutes() {
        return minutesFor(retryAfterSeconds);
    }

    private static long minutesFor(long seconds) {
        return Math.max(1, (seconds + 59) / 60);
    }

    private static String buildMessage(long minutes) {
        return "Demasiados intentos fallidos. Probá de nuevo en " + minutes
                + (minutes == 1 ? " minuto." : " minutos.");
    }
}
