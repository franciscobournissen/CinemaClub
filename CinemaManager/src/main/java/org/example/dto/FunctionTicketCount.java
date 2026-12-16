package org.example.dto;

/** Tickets vendidos de una función (resultado de una consulta agrupada). */
public record FunctionTicketCount(Long functionId, long ticketsSold) {
}
