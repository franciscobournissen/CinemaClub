package org.example.controller;

import org.example.model.Ticket;
import org.example.security.AuthUser;
import org.example.dto.PurchaseResponseDTO;
import org.example.dto.SeatDTO;
import org.example.service.TicketPurchaseService;
import org.example.service.TicketService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;
    private final TicketPurchaseService purchaseService;

    public TicketController(TicketService service, TicketPurchaseService purchaseService) {
        this.service = service;
        this.purchaseService = purchaseService;
    }

    public record TicketRequest(Long userId, Long functionId, int rowNumber, int colNumber) {}

    @PostMapping("/buy")
    public ResponseEntity<Ticket> buyTicket(@RequestBody TicketRequest request,
                                            @AuthenticationPrincipal AuthUser authUser) {
        if (!canAccess(authUser, request.userId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        Ticket ticket = service.buyTicket(
                request.userId(),
                request.functionId(),
                request.rowNumber(),
                request.colNumber()
        );
        return ResponseEntity.ok(ticket);
    }

    public record SeatRequest(int rowNumber, int colNumber) {}

    public record MultiTicketRequest(Long userId, Long functionId, java.util.List<SeatRequest> seats) {}

    @PostMapping("/buy-many")
    public ResponseEntity<PurchaseResponseDTO> buyMany(@RequestBody MultiTicketRequest request,
                                                       @AuthenticationPrincipal AuthUser authUser) {
        if (!canAccess(authUser, request.userId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        java.util.List<SeatDTO> seats = request.seats() == null ? null : request.seats().stream()
                .map(s -> s == null ? null : new SeatDTO(s.rowNumber(), s.colNumber()))
                .toList();
        return ResponseEntity.ok(purchaseService.buyMany(request.userId(), request.functionId(), seats));
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<java.util.List<org.example.dto.TicketResponseDTO>> getMyTickets(@PathVariable Long userId,
                                                                                      @AuthenticationPrincipal AuthUser authUser) {
        if (!canAccess(authUser, userId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        var myTickets = service.getTicketsByUser(userId);
        return ResponseEntity.ok(myTickets);
    }

    @GetMapping("/summary")
    public ResponseEntity<org.example.dto.SalesSummaryDTO> getSalesSummary() {
        return ResponseEntity.ok(service.getSalesSummary());
    }

    // A client can only act on their own tickets; an admin can act on anyone's.
    private boolean canAccess(AuthUser authUser, Long userId) {
        return authUser.isAdmin() || authUser.id().equals(userId);
    }
}
