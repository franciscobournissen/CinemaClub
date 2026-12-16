package org.example.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * endTime = real end of the movie (no cleaning buffer); empty errors = publishable.
 * ticketsSold = tickets already sold for the function being edited (0 when creating).
 */
public record FunctionCheckResponse(LocalDateTime endTime, List<String> errors, long ticketsSold) {

    public FunctionCheckResponse(LocalDateTime endTime, List<String> errors) {
        this(endTime, errors, 0);
    }
}
