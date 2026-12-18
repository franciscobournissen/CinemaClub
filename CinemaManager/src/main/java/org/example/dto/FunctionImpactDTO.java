package org.example.dto;

/** Lo que se perdería al eliminar una función (solo lectura, para la advertencia de la UI). */
public record FunctionImpactDTO(long ticketsSold, boolean started) {
}
