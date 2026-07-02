package com.easylife.app.weekplan;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

interface WeekPlanItemRepository extends JpaRepository<WeekPlanItem, Long> {

    Optional<WeekPlanItem> findByTaskId(Long taskId);

}
