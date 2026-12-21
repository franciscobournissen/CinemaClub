package org.example.dto;

/** What deleting a movie would remove (read-only, backs the UI warning). */
public record MovieImpactDTO(long functions, long upcomingFunctions, long ticketsSold, long upcomingTicketsSold) {
}
