package org.example.dto;

import java.util.List;

public record SalesSummaryDTO(
        long ticketsSold,
        long totalRevenue,          // sum of the price paid per ticket (function price if none recorded)
        double averageOccupancy,    // % of seats sold over all seats of all functions (0-100)
        List<RoomOccupancyDTO> rooms,
        List<MovieSalesDTO> topMovies,                 // up to 5 movies with sales
        List<DailySalesDTO> dailySales,                // last 7 days including today, oldest first
        List<FunctionOccupancyDTO> upcomingFunctions   // next 8 functions
) {
}
