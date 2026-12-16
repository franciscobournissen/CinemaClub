package org.example.dto;

import java.util.List;

public record SalesSummaryDTO(
        long ticketsSold,
        long totalRevenue,          // suma del precio actual de la función de cada ticket vendido
        double averageOccupancy,    // % de asientos vendidos sobre el total de asientos de todas las funciones (0 a 100)
        List<RoomOccupancyDTO> rooms,
        List<MovieSalesDTO> topMovies,                 // hasta 5 películas con ventas
        List<DailySalesDTO> dailySales,                // últimos 7 días incluyendo hoy, del más antiguo al más reciente
        List<FunctionOccupancyDTO> upcomingFunctions   // próximas 8 funciones
) {
}
