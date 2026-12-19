package org.example.dto;

import java.util.List;

public record PurchaseResponseDTO(List<PurchasedSeatDTO> tickets, int totalPaid) {
}
