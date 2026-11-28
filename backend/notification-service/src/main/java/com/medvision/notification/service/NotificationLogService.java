package com.medvision.notification.service;

import com.medvision.notification.dto.NotificationRecord;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
public class NotificationLogService {

    private static final int MAX_RECORDS = 50;
    private final Deque<NotificationRecord> records = new ConcurrentLinkedDeque<>();

    public void record(NotificationRecord entry) {
        records.addFirst(entry);
        while (records.size() > MAX_RECORDS) {
            records.pollLast();
        }
    }

    public List<NotificationRecord> findRecent() {
        return new ArrayList<>(records);
    }

    public void clear() {
        records.clear();
    }
}
