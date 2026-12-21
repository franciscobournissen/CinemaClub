package org.example.dto;

/** What deleting a function would remove (read-only, backs the UI warning). */
public record FunctionImpactDTO(long ticketsSold, boolean started) {
}
