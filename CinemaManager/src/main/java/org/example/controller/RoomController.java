package org.example.controller;

import org.example.model.CinemaRoom;
import org.example.repository.CinemaRoomRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final CinemaRoomRepository roomRepository;

    public RoomController(CinemaRoomRepository roomRepository) {
        this.roomRepository = roomRepository;
    }

    @GetMapping
    public List<CinemaRoom> getAllRooms() {
        return roomRepository.findAll();
    }
}
