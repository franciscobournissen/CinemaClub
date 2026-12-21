package org.example.dto;

public record RoomOccupancyDTO(
        Long roomId,
        String roomName,
        int capacity,       // seats per function
        long functions,     // functions scheduled in the room
        long ticketsSold,
        double occupancy    // % of seats sold over capacity * functions (0-100)
) {
}
