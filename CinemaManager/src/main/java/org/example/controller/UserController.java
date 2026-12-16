package org.example.controller;

import org.example.dto.UserCreateRequest;
import org.example.dto.UserUpdateRequest;
import org.example.model.User;
import org.example.security.AuthUser;
import org.example.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;

    public UserController(UserService service) {
        this.service = service;
    }

    @GetMapping
    public List<User> getAllUsers() {
        return service.findAll();
    }

    @PostMapping
    public User createUser(@RequestBody UserCreateRequest request, @AuthenticationPrincipal AuthUser actor) {
        return service.create(request, actor.id());
    }

    @PutMapping("/{id}")
    public ResponseEntity<User> updateUser(@PathVariable Long id, @RequestBody UserUpdateRequest request,
                                           @AuthenticationPrincipal AuthUser actor) {
        return service.update(id, request, actor.id())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
