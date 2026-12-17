package com.medvision.auth.service;

import com.medvision.auth.dto.LoginRequest;
import com.medvision.auth.dto.LoginResponse;
import com.medvision.auth.dto.PatientAccountCreatedEvent;
import com.medvision.auth.dto.PatientAccountRequest;
import com.medvision.auth.dto.UserRequest;
import com.medvision.auth.entity.Role;
import com.medvision.auth.entity.User;
import com.medvision.auth.exception.AuthException;
import com.medvision.auth.exception.ConflictException;
import com.medvision.auth.mapper.UserMapper;
import com.medvision.auth.repository.UserRepository;
import com.medvision.auth.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RabbitTemplate rabbitTemplate;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthService authService;
    private UserService userService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService("unit-test-secret-key-at-least-32-characters-long", 60);
        UserMapper mapper = new UserMapper();
        authService = new AuthService(userRepository, passwordEncoder, jwtService, mapper);
        userService = new UserService(
                userRepository,
                passwordEncoder,
                mapper,
                rabbitTemplate,
                "medvision.events",
                "patient.account.created"
        );
    }

    @Test
    void loginSuccessReturnsValidJwt() {
        User admin = new User();
        admin.setId(1L);
        admin.setUsername("admin");
        admin.setPasswordHash(passwordEncoder.encode("secret123"));
        admin.setFullName("Admin");
        admin.setEmail("admin@medvision.local");
        admin.setRole(Role.ADMIN);
        admin.setActive(true);

        when(userRepository.findByUsername("admin")).thenReturn(Optional.of(admin));

        LoginResponse response = authService.login(new LoginRequest("ADMIN", "secret123"));

        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(jwtService.isValid(response.token())).isTrue();
        assertThat(response.user().role()).isEqualTo(Role.ADMIN);
    }

    @Test
    void loginRejectsWrongPassword() {
        User doctor = new User();
        doctor.setUsername("doc");
        doctor.setPasswordHash(passwordEncoder.encode("correct-pw"));
        doctor.setRole(Role.DOCTOR);
        doctor.setActive(true);

        when(userRepository.findByUsername("doc")).thenReturn(Optional.of(doctor));

        assertThatThrownBy(() -> authService.login(new LoginRequest("doc", "wrong-pw")))
                .isInstanceOf(AuthException.class);
    }

    @Test
    void createDuplicateUsernameThrowsConflict() {
        when(userRepository.existsByUsername("dr.ali")).thenReturn(true);

        assertThatThrownBy(() -> userService.create(
                new UserRequest("dr.ali", "password123", "Dr Ali", "ali@medvision.local", Role.DOCTOR)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void createPatientAccountPublishesCredentialsEvent() {
        when(userRepository.existsByUsername("patient.karim")).thenReturn(false);
        when(userRepository.existsByEmail("karim@exemple.fr")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(15L);
            return u;
        });

        userService.createPatientAccount(new PatientAccountRequest(
                "patient.karim",
                "TempPass123",
                "Karim Idrissi",
                "Karim@Exemple.fr",
                42L
        ));

        ArgumentCaptor<PatientAccountCreatedEvent> captor = ArgumentCaptor.forClass(PatientAccountCreatedEvent.class);
        verify(rabbitTemplate).convertAndSend(eq("medvision.events"), eq("patient.account.created"), captor.capture());

        PatientAccountCreatedEvent event = captor.getValue();
        assertThat(event.userId()).isEqualTo(15L);
        assertThat(event.patientId()).isEqualTo(42L);
        assertThat(event.username()).isEqualTo("patient.karim");
        assertThat(event.password()).isEqualTo("TempPass123");
        assertThat(event.fullName()).isEqualTo("Karim Idrissi");
        assertThat(event.email()).isEqualTo("karim@exemple.fr");
    }
}
