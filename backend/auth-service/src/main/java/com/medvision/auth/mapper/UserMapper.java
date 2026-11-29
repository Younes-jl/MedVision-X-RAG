package com.medvision.auth.mapper;

import com.medvision.auth.dto.UserResponse;
import com.medvision.auth.entity.User;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {

    public UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.getPatientId(),
                user.isActive(),
                user.getCreatedAt()
        );
    }
}
