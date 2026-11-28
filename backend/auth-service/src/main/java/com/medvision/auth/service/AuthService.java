package com.medvision.auth.service;

import com.medvision.auth.dto.LoginRequest;
import com.medvision.auth.dto.LoginResponse;
import com.medvision.auth.dto.UserResponse;
import com.medvision.auth.entity.User;
import com.medvision.auth.exception.AuthException;
import com.medvision.auth.exception.UserNotFoundException;
import com.medvision.auth.mapper.UserMapper;
import com.medvision.auth.repository.UserRepository;
import com.medvision.auth.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final UserMapper userMapper;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       UserMapper userMapper) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.userMapper = userMapper;
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByUsername(normalizedUsername)
                .orElseThrow(() -> new AuthException("Identifiants invalides"));

        if (!user.isActive()) {
            throw new AuthException("Compte désactivé");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new AuthException("Identifiants invalides");
        }

        String token = jwtService.generateToken(user);
        return new LoginResponse(
                token,
                "Bearer",
                jwtService.getExpirationMinutes(),
                userMapper.toResponse(user)
        );
    }

    @Transactional(readOnly = true)
    public UserResponse currentUser(String username) {
        User user = userRepository.findByUsername(username.trim().toLowerCase(Locale.ROOT))
                .orElseThrow(() -> new UserNotFoundException(username));
        return userMapper.toResponse(user);
    }
}
