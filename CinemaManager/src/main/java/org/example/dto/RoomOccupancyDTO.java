package org.example.dto;

public record RoomOccupancyDTO(
        Long roomId,
        String roomName,
        int capacity,       // asientos por función
        long functions,     // funciones programadas en la sala
        long ticketsSold,
        double occupancy    // % de asientos vendidos sobre capacity * functions (0 a 100)
) {
}
