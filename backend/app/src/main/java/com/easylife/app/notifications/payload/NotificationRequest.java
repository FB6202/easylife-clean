package com.easylife.app.notifications.payload;

import com.easylife.app.shared.enums.NotificationChannel;
import com.easylife.app.shared.enums.NotificationType;
import com.easylife.app.shared.enums.ReferenceType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.time.LocalDateTime;
import java.util.List;

public record NotificationRequest(
        @NotBlank String title,
        String message,
        NotificationType type,
        @NotEmpty List<NotificationChannel> channels,
        ReferenceType referenceType,
        Long referenceId,
        LocalDateTime scheduledAt
) {}
