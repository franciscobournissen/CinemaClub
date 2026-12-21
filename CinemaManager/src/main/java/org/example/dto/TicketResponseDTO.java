package org.example.dto;

import java.time.LocalDateTime;

/**
 * A ticket as shown in "Mis tickets". {@code functionStartTime} is when the screening starts (the date
 * that matters to the holder); {@code purchaseDate} is when the ticket was bought.
 */
public record TicketResponseDTO(
        Long ticketId,
        String movieTitle,
        String roomName,
        int rowNumber,
        int colNumber,
        LocalDateTime purchaseDate,
        Long functionId,
        LocalDateTime functionStartTime,
        String posterUrl
) {
}
