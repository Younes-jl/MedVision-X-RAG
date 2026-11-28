package com.medvision.notification.controller;

import com.medvision.notification.dto.NotificationRecord;
import com.medvision.notification.service.NotificationLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationLogService logService;

    public NotificationController(NotificationLogService logService) {
        this.logService = logService;
    }

    @GetMapping
    public ResponseEntity<List<NotificationRecord>> recent() {
        return ResponseEntity.ok(logService.findRecent());
    }
}
