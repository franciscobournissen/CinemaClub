package org.example.dto;

import java.time.LocalDateTime;

public record TicketResponseDTO(
        Long ticketId,
        String movieTitle,
        String roomName,
        int rowNumber,
        int colNumber,
        LocalDateTime purchaseDate
) {
}