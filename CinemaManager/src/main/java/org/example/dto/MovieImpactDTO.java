package org.example.dto;

/** Lo que se perdería al eliminar una película (solo lectura, para la advertencia de la UI). */
public record MovieImpactDTO(long functions, long upcomingFunctions, long ticketsSold, long upcomingTicketsSold) {
}
