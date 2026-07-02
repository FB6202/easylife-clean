package com.easylife.app.todos;

import com.easylife.app.categories.api.CategoryApi;
import com.easylife.app.shared.enums.TodoStatus;
import com.easylife.app.shared.events.TodoStatusChangedEvent;
import com.easylife.app.shared.events.WeekPlanItemToggledEvent;
import com.easylife.app.shared.payload.PageResponse;
import com.easylife.app.todos.payload.TodoFilter;
import com.easylife.app.todos.payload.TodoRequest;
import com.easylife.app.todos.payload.TodoResponse;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
class TodoServiceImpl implements TodoService {

    private final TodoRepository todoRepository;
    private final TodoMapper todoMapper;
    private final CategoryApi categoryApi;

    private final ApplicationEventPublisher eventPublisher;

    @Override
    public TodoResponse create(TodoRequest request, Long userId) {
        validateCategories(request.categoryIds(), userId);
        Todo todo = todoMapper.toEntity(request, userId);
        todo.setCreatedAt(LocalDateTime.now());
        Todo saved = todoRepository.save(todo);
        return todoMapper.toResponse(saved,
                categoryApi.findPreviewsByIds(saved.getCategoryIds()));
    }

    @Override
    public TodoResponse findById(Long id, Long userId) {
        Todo todo = todoRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new EntityNotFoundException("Todo not found"));
        return todoMapper.toResponse(todo,
                categoryApi.findPreviewsByIds(todo.getCategoryIds()));
    }

    @Override
    public PageResponse<TodoResponse> findAll(Long userId, TodoFilter filter, int page, int size) {
        Specification<Todo> spec = TodoSpecification.build(userId, filter);
        Page<Todo> result = todoRepository.findAll(spec, PageRequest.of(page, size));
        return new PageResponse<>(
                result.getContent().stream()
                        .map(todo -> todoMapper.toResponse(todo,
                                categoryApi.findPreviewsByIds(todo.getCategoryIds())))
                        .toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    @Override
    @Transactional
    public TodoResponse update(Long id, TodoRequest request, Long userId) {
        Todo todo = todoRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new EntityNotFoundException("Todo not found"));

        TodoStatus oldStatus = todo.getStatus();
        todoMapper.update(todo, request);
        todo.setUpdatedAt(LocalDateTime.now());
        Todo saved = todoRepository.save(todo);

        if (oldStatus != saved.getStatus()) {
            System.out.println("Das hier wird jetzt aufgerufen");
            eventPublisher.publishEvent(
                    new TodoStatusChangedEvent(saved.getId(), saved.getStatus() == TodoStatus.DONE)
            );
        }

        return todoMapper.toResponse(saved, categoryApi.findPreviewsByIds(saved.getCategoryIds()));
    }

    @ApplicationModuleListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onWeekPlanItemToggled(WeekPlanItemToggledEvent event) {
        todoRepository.findById(event.taskId()).ifPresent(todo -> {
            todo.setStatus(event.done() ? TodoStatus.DONE : TodoStatus.OPEN);
            todo.setUpdatedAt(LocalDateTime.now());
            todoRepository.save(todo);
        });
    }

    @Override
    public void delete(Long id, Long userId) {
        Todo todo = todoRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new EntityNotFoundException("Todo not found"));
        todoRepository.delete(todo);
    }

    @Override
    public List<TodoResponse> findDashboard(Long userId) {
        // Top 3 tasks: OPEN or IN_PROGRESS, sorted by priority DESC, then dueDate ASC
        TodoFilter filter = new TodoFilter(null, null, null, null, null, null);
        Specification<Todo> spec = TodoSpecification.build(userId, filter)
                .and((root, query, cb) ->
                        cb.or(
                                cb.equal(root.get("status"), TodoStatus.OPEN),
                                cb.equal(root.get("status"), TodoStatus.IN_PROGRESS)
                        )
                );

        Sort sort = Sort.by(
                Sort.Order.desc("priority"),
                Sort.Order.asc("dueDate")
        );

        Page<Todo> result = todoRepository.findAll(spec, PageRequest.of(0, 3, sort));
        return result.getContent().stream()
                .map(todo -> todoMapper.toResponse(todo,
                        categoryApi.findPreviewsByIds(todo.getCategoryIds())))
                .toList();
    }

    private void validateCategories(List<Long> categoryIds, Long userId) {
        if (categoryIds != null && !categoryIds.isEmpty()) {
            if (categoryIds.size() > 5) {
                throw new IllegalArgumentException("Maximum 5 categories allowed");
            }
            categoryIds.forEach(categoryId -> {
                if (!categoryApi.existsByIdAndUserId(categoryId, userId)) {
                    throw new EntityNotFoundException("Category not found: " + categoryId);
                }
            });
        }
    }

}
