package com.easylife.app.notifications;

import com.easylife.app.notifications.payload.NotificationRequest;
import com.easylife.app.notifications.payload.NotificationResponse;
import com.easylife.app.shared.enums.NotificationChannel;
import com.easylife.app.shared.enums.NotificationType;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;

@Component
class NotificationMapper {

    public NotificationResponse toResponse(Notification notification) {
        return new NotificationResponse(
                notification.getId(),
                notification.getTitle(),
                notification.getMessage(),
                notification.getType(),
                new ArrayList<>(notification.getChannels()),
                notification.getReferenceType(),
                notification.getReferenceId(),
                notification.getAlreadyRead(),
                notification.getScheduledAt(),
                notification.getSentAt(),
                notification.getCreatedAt()
        );
    }

    public Notification toEntity(NotificationRequest request, Long userId) {
        return Notification.builder()
                .title(request.title())
                .message(request.message())
                .type(request.type() != null ? request.type() : NotificationType.INFO)
                .channels(resolveChannels(request))
                .referenceType(request.referenceType())
                .referenceId(request.referenceId())
                .alreadyRead(false)
                .scheduledAt(request.scheduledAt())
                .createdAt(LocalDateTime.now())
                .userId(userId)
                .build();
    }

    public void updateEntity(Notification notification, NotificationRequest request) {
        notification.setTitle(request.title());
        notification.setMessage(request.message());
        notification.setType(request.type() != null ? request.type() : NotificationType.INFO);
        notification.setChannels(resolveChannels(request));
        notification.setReferenceType(request.referenceType());
        notification.setReferenceId(request.referenceId());
        notification.setScheduledAt(request.scheduledAt());
    }

    public void markAsRead(Notification notification) {
        notification.setAlreadyRead(true);
        notification.setSentAt(LocalDateTime.now());
    }

    private Set<NotificationChannel> resolveChannels(NotificationRequest request) {
        return request.channels() != null && !request.channels().isEmpty()
                ? new HashSet<>(request.channels())
                : Set.of(NotificationChannel.IN_APP);
    }

}