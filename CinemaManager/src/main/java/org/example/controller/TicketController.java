package org.example.controller;

import org.example.model.Ticket;
import org.example.service.TicketService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;

    public TicketController(TicketService service) {
        this.service = service;
    }

    public record TicketRequest(Long userId, Long functionId, int rowNumber, int colNumber) {}

    @PostMapping("/buy")
    public ResponseEntity<Ticket> buyTicket(@RequestBody TicketRequest request) {
        Ticket ticket = service.buyTicket(
                request.userId(),
                request.functionId(),
                request.rowNumber(),
                request.colNumber()
        );
        return ResponseEntity.ok(ticket);
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<java.util.List<org.example.dto.TicketResponseDTO>> getMyTickets(@PathVariable Long userId) {
        var myTickets = service.getTicketsByUser(userId);
        return ResponseEntity.ok(myTickets);
    }

    @GetMapping("/summary")
    public ResponseEntity<org.example.dto.SalesSummaryDTO> getSalesSummary() {
        return ResponseEntity.ok(service.getSalesSummary());
    }
}