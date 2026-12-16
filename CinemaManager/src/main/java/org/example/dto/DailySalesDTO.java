package org.example.dto;

import java.time.LocalDate;

public record DailySalesDTO(LocalDate date, long ticketsSold, long revenue) {
}
