package org.example.dto;

import java.time.LocalDateTime;

public record FunctionOccupancyDTO(
        Long functionId,
        String movieTitle,
        String roomName,
        LocalDateTime startTime,
        int capacity,
        long ticketsSold,
        double occupancy    // % de asientos vendidos sobre capacity (0 a 100, un decimal)
) {
}
