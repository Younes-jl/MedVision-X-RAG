package com.medvision.auth.controller;

import com.medvision.auth.dto.PatientAccountRequest;
import com.medvision.auth.dto.UserRequest;
import com.medvision.auth.dto.UserResponse;
import com.medvision.auth.dto.UserUpdateRequest;
import com.medvision.auth.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public ResponseEntity<List<UserResponse>> findAll() {
        return ResponseEntity.ok(userService.findAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(userService.findById(id));
    }

    @PostMapping
    public ResponseEntity<UserResponse> create(@Valid @RequestBody UserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.create(request));
    }

    @PostMapping("/patients")
    public ResponseEntity<UserResponse> createPatientAccount(@Valid @RequestBody PatientAccountRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.createPatientAccount(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserResponse> update(@PathVariable Long id,
                                               @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(userService.update(id, request));
    }

    @PatchMapping({"/{id}/active", "/{id}/enabled"})
    public ResponseEntity<UserResponse> setActive(@PathVariable Long id,
                                                  @RequestParam(required = false) Boolean active,
                                                  @RequestParam(required = false) Boolean enabled) {
        boolean targetState = active != null
                ? active
                : (enabled != null ? enabled : !userService.findById(id).active());
        return ResponseEntity.ok(userService.setActive(id, targetState));
    }
}
