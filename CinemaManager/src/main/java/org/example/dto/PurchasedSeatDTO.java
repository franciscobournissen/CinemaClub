package org.example.dto;

public record PurchasedSeatDTO(Long ticketId, int rowNumber, int colNumber, int pricePaid) {
}
