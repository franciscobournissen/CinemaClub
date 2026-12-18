package org.example.dto;

/** Lo que se perdería al eliminar una sala (solo lectura, para la advertencia de la UI). */
public record RoomImpactDTO(long functions, long upcomingFunctions, long ticketsSold, long upcomingTicketsSold) {
}
