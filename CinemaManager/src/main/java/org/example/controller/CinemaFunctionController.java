package org.example.controller;

import org.example.model.CinemaFunction;
import org.example.service.CinemaFunctionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import org.example.dto.FunctionCheckRequest;
import org.example.dto.FunctionCheckResponse;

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
        try {
            CinemaFunction savedFunction = service.createFunction(movieId, roomId, functionDetails);
            return ResponseEntity.ok(savedFunction);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/check")
    public FunctionCheckResponse checkFunction(@RequestBody FunctionCheckRequest request) {
        return service.checkFunction(request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<CinemaFunction> deleteFunction(@PathVariable Long id) {
        Optional<CinemaFunction> deleted = service.deleteFunction(id);
        return deleted.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
