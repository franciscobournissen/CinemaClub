package org.example.dto;

/** What deleting a room would remove (read-only, backs the UI warning). */
public record RoomImpactDTO(long functions, long upcomingFunctions, long ticketsSold, long upcomingTicketsSold) {
}
