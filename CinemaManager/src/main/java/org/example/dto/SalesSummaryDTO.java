package org.example.dto;

import java.util.List;

public record SalesSummaryDTO(
        long ticketsSold,
        long totalRevenue,          // suma del precio actual de la función de cada ticket vendido
        double averageOccupancy,    // % de asientos vendidos sobre el total de asientos de todas las funciones (0 a 100)
        List<RoomOccupancyDTO> rooms
) {
}
