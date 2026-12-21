package org.example.dto;

/** Tickets sold for one function (grouped query result). */
public record FunctionTicketCount(Long functionId, long ticketsSold) {
}
