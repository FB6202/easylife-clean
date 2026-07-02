package com.easylife.app.shared.events;

public record TodoStatusChangedEvent(Long taskId, boolean done) {}
