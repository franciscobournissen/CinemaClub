package org.example.dto;

import java.time.LocalDateTime;

public record FunctionUpdateRequest(Long movieId, Long roomId, LocalDateTime startTime, int price) {
}
