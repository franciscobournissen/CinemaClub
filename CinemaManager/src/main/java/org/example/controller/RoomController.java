package org.example.controller;

import org.example.dto.RoomImpactDTO;
import org.example.model.CinemaRoom;
import org.example.security.AuthUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.example.service.RoomService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final RoomService service;

    public RoomController(RoomService service) {
        this.service = service;
    }

    @GetMapping
    public List<CinemaRoom> getAllRooms() {
        return service.getAllRooms();
    }

    @PostMapping
    public ResponseEntity<CinemaRoom> createRoom(@RequestBody CinemaRoom room) {
        return ResponseEntity.ok(service.createRoom(room));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CinemaRoom> updateRoom(@PathVariable Long id, @RequestBody CinemaRoom room) {
        return service.updateRoom(id, room).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/impact")
    public ResponseEntity<RoomImpactDTO> getDeleteImpact(@PathVariable Long id) {
        return service.getDeleteImpact(id).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<CinemaRoom> deleteRoom(@PathVariable Long id,
                                                 @AuthenticationPrincipal AuthUser authUser) {
        return service.deleteRoom(id, authUser == null ? null : authUser.id()).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
