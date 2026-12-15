package org.example.dto;

import java.time.LocalDateTime;

public record FunctionCheckRequest(Long movieId, Long roomId, LocalDateTime startTime, int price) {
}
