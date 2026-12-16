package org.example.dto;

import java.time.LocalDateTime;

/** functionId is optional: null = checking a new function, present = checking an edit of that function. */
public record FunctionCheckRequest(Long movieId, Long roomId, LocalDateTime startTime, int price, Long functionId) {

    public FunctionCheckRequest(Long movieId, Long roomId, LocalDateTime startTime, int price) {
        this(movieId, roomId, startTime, price, null);
    }
}
