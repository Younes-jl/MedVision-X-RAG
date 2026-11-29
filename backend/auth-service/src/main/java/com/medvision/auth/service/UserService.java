package com.medvision.auth.service;

import com.medvision.auth.dto.PatientAccountRequest;
import com.medvision.auth.dto.UserRequest;
import com.medvision.auth.dto.UserResponse;
import com.medvision.auth.dto.UserUpdateRequest;
import com.medvision.auth.entity.Role;
import com.medvision.auth.entity.User;
import com.medvision.auth.exception.ConflictException;
import com.medvision.auth.exception.UserNotFoundException;
import com.medvision.auth.mapper.UserMapper;
import com.medvision.auth.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class UserService {

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final UserMapper mapper;

    public UserService(UserRepository repository, PasswordEncoder passwordEncoder, UserMapper mapper) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> findAll() {
        return repository.findAllByOrderByCreatedAtDescIdDesc()
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public UserResponse findById(Long id) {
        return repository.findById(id)
                .map(mapper::toResponse)
                .orElseThrow(() -> new UserNotFoundException(id));
    }

    @Transactional
    public UserResponse create(UserRequest request) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);

        if (repository.existsByUsername(normalizedUsername)) {
            throw new ConflictException("Nom d'utilisateur déjà utilisé : " + normalizedUsername);
        }
        if (repository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("Email déjà utilisé : " + normalizedEmail);
        }

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);
        user.setRole(request.role());
        user.setPatientId(request.patientId());
        user.setActive(true);

        return mapper.toResponse(repository.save(user));
    }

    @Transactional
    public UserResponse createPatientAccount(PatientAccountRequest request) {
        return create(new UserRequest(
                request.username(),
                request.password(),
                request.fullName(),
                request.email(),
                Role.PATIENT,
                request.patientId()
        ));
    }

    @Transactional
    public UserResponse update(Long id, UserUpdateRequest request) {
        User existing = repository.findById(id)
                .orElseThrow(() -> new UserNotFoundException(id));

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (repository.existsByEmailAndIdNot(normalizedEmail, id)) {
            throw new ConflictException("Email déjà utilisé : " + normalizedEmail);
        }

        existing.setFullName(request.fullName().trim());
        existing.setEmail(normalizedEmail);
        existing.setRole(request.role());
        if (request.active() != null) {
            existing.setActive(request.active());
        }
        if (request.password() != null && !request.password().isBlank()) {
            existing.setPasswordHash(passwordEncoder.encode(request.password()));
        }

        return mapper.toResponse(repository.save(existing));
    }

    @Transactional
    public UserResponse setActive(Long id, boolean active) {
        User existing = repository.findById(id)
                .orElseThrow(() -> new UserNotFoundException(id));
        existing.setActive(active);
        return mapper.toResponse(repository.save(existing));
    }
}
