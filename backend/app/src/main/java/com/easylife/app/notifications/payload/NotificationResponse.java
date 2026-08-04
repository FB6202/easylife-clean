package com.easylife.app.notifications.payload;

import com.easylife.app.shared.enums.NotificationChannel;
import com.easylife.app.shared.enums.NotificationType;
import com.easylife.app.shared.enums.ReferenceType;

import java.time.LocalDateTime;
import java.util.List;

public record NotificationResponse(
        Long id,
        String title,
        String message,
        NotificationType type,
        List<NotificationChannel> channels,
        ReferenceType referenceType,
        Long referenceId,
        Boolean alreadyRead,
        LocalDateTime scheduledAt,
        LocalDateTime sentAt,
        LocalDateTime createdAt
) {}
