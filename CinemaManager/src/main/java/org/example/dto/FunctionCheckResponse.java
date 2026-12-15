package org.example.dto;

import java.time.LocalDateTime;
import java.util.List;

/** endTime = real end of the movie (no cleaning buffer); empty errors = publishable. */
public record FunctionCheckResponse(LocalDateTime endTime, List<String> errors) {
}
