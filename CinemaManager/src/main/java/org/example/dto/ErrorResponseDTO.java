package org.example.dto;

import java.time.LocalDateTime;

public record ErrorResponseDTO(
        String error,
        int status,
        LocalDateTime timestamp
) {
}