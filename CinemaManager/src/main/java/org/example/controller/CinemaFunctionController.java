package org.example.controller;

import org.example.model.CinemaFunction;
import org.example.service.CinemaFunctionService;
import org.example.dto.FunctionImpactDTO;
import org.example.security.AuthUser;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import org.example.dto.FunctionCheckRequest;
import org.example.dto.FunctionCheckResponse;
import org.example.dto.FunctionUpdateRequest;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/functions")
public class CinemaFunctionController {

    private final CinemaFunctionService service;

    public CinemaFunctionController(CinemaFunctionService service) {
        this.service = service;
    }

    @GetMapping
    public List<CinemaFunction> getAllFunctions() {
        return service.getAllFunctions();
    }

    @GetMapping("/{functionId}/occupied-seats")
    public List<org.example.dto.SeatDTO> getOccupiedSeats(@PathVariable Long functionId) {
        return service.getOccupiedSeats(functionId);
    }

    @PostMapping("/movie/{movieId}/room/{roomId}")
    public ResponseEntity<?> createFunction(@PathVariable Long movieId,
                                            @PathVariable Long roomId,
                                            @RequestBody CinemaFunction functionDetails) {
        return ResponseEntity.ok(service.createFunction(movieId, roomId, functionDetails));
    }

    @PostMapping("/check")
    public FunctionCheckResponse checkFunction(@RequestBody FunctionCheckRequest request) {
        return service.checkFunction(request);
    }

    @PutMapping("/{id}")
    public ResponseEntity<CinemaFunction> updateFunction(@PathVariable Long id,
                                                         @RequestBody FunctionUpdateRequest request) {
        return service.updateFunction(id, request).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/impact")
    public ResponseEntity<FunctionImpactDTO> getDeleteImpact(@PathVariable Long id) {
        return service.getDeleteImpact(id).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<CinemaFunction> deleteFunction(@PathVariable Long id,
                                                         @AuthenticationPrincipal AuthUser authUser) {
        Optional<CinemaFunction> deleted = service.deleteFunction(id, authUser == null ? null : authUser.id());
        return deleted.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
