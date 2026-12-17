package com.medvision.auth.service;

import com.medvision.auth.dto.PatientAccountCreatedEvent;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final UserMapper mapper;
    private final RabbitTemplate rabbitTemplate;
    private final String exchange;
    private final String patientAccountRoutingKey;

    public UserService(UserRepository repository, PasswordEncoder passwordEncoder, UserMapper mapper) {
        this(repository, passwordEncoder, mapper, null, "medvision.events", "patient.account.created");
    }

    @Autowired
    public UserService(UserRepository repository,
                       PasswordEncoder passwordEncoder,
                       UserMapper mapper,
                       RabbitTemplate rabbitTemplate,
                       @Value("${app.rabbitmq.exchange:medvision.events}") String exchange,
                       @Value("${app.rabbitmq.patient-account-routing-key:patient.account.created}") String patientAccountRoutingKey) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
        this.rabbitTemplate = rabbitTemplate;
        this.exchange = exchange;
        this.patientAccountRoutingKey = patientAccountRoutingKey;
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
        UserResponse created = create(new UserRequest(
                request.username(),
                request.password(),
                request.fullName(),
                request.email(),
                Role.PATIENT,
                request.patientId()
        ));

        publishPatientAccountCreated(created, request.password());
        return created;
    }

    private void publishPatientAccountCreated(UserResponse created, String rawPassword) {
        if (rabbitTemplate == null) {
            return;
        }
        PatientAccountCreatedEvent event = new PatientAccountCreatedEvent(
                created.id(),
                created.patientId(),
                created.username(),
                rawPassword,
                created.fullName(),
                created.email(),
                Instant.now()
        );
        try {
            rabbitTemplate.convertAndSend(exchange, patientAccountRoutingKey, event);
        } catch (Exception ex) {
            log.warn("Publication RabbitMQ ignorée pour le compte patient {} : {}",
                    created.username(), ex.getMessage());
        }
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
