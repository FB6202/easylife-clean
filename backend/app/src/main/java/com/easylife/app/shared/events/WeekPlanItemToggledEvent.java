package com.easylife.app.shared.events;

public record WeekPlanItemToggledEvent(Long taskId, boolean done) {}
