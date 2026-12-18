package org.example.dto;

/** Resultado de una consulta agrupada: total y cuántos corresponden a funciones futuras. */
public record TotalAndUpcoming(long total, long upcoming) {
}
