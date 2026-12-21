package org.example.dto;

import java.time.LocalDateTime;

public record FunctionOccupancyDTO(
        Long functionId,
        String movieTitle,
        String roomName,
        LocalDateTime startTime,
        int capacity,
        long ticketsSold,
        double occupancy    // % of seats sold over capacity (0-100, one decimal)
) {
}
