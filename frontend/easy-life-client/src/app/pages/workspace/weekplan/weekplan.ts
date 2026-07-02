import { Component, signal, computed, inject, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PaginationComponent } from '../../../shared/components/pagination/pagination';
import {
  FilterPanelComponent,
  FilterField,
  FilterValues,
} from '../../../shared/components/filter/filter';
import { WeekPlanService } from '../../../core/services/weekplan-service';
import { CategoryService } from '../../../core/services/category-service';
import { TodoService } from '../../../core/services/todo-service';
import { AiAgentService } from '../../../core/services/ai-agent';
import {
  WeekPlanResponse,
  WeekPlanFilter,
  WeekPlanStatus,
  WeekPlanRequest,
  WeekPlanItemRequest,
} from '../../../core/models/weekplan.model';
import { TodoRequest } from '../../../core/models/todo.model';
import { environment } from '../../../../environments/environment';

interface WeekPlanFormItem {
  id: number | null;
  title: string;
  description: string;
  done: boolean;
  dueDate: string;
  createAsTask: boolean;
  taskId: number | null;
  deleted?: boolean;
}

interface WeekPlanForm {
  title: string;
  intention: string;
  startDate: string;
  endDate: string;
  status: WeekPlanStatus;
  reflection: string;
  categoryIds: number[];
  items: WeekPlanFormItem[];
}

interface TaskPreview {
  id: number;
  title: string;
  dueDate: string;
  categoryColor: string;
  categoryIcon: string;
}

@Component({
  selector: 'app-weekplan',
  imports: [CommonModule, FormsModule, PaginationComponent, FilterPanelComponent],
  templateUrl: './weekplan.html',
  styleUrl: './weekplan.scss',
})
export class WeekplanComponent implements OnInit {
  private readonly userId = environment.userId;
  private readonly weekPlanService = inject(WeekPlanService);
  private readonly categoryService = inject(CategoryService);
  private readonly todoService = inject(TodoService);
  private readonly aiAgent = inject(AiAgentService);

  readonly statuses: WeekPlanStatus[] = ['ACTIVE', 'COMPLETED', 'DRAFT', 'ABANDONED'];

  // ── Service State ──────────────────────────────────────────────────────────
  readonly paginatedWeekplans = this.weekPlanService.weekPlans;
  readonly currentPage = this.weekPlanService.currentPage;
  readonly pageSize = this.weekPlanService.pageSize;
  readonly totalPages = this.weekPlanService.totalPages;
  readonly totalElements = this.weekPlanService.totalElements;
  readonly saving = this.weekPlanService.saving;
  readonly deleting = this.weekPlanService.deleting;

  readonly availableCategories = this.categoryService.allCategories;

  // ── Inline Feedback ────────────────────────────────────────────────────────
  readonly createError = signal(false);
  readonly editError = signal(false);
  readonly deleteError = signal(false);

  // ── Item Modal ─────────────────────────────────────────────────────────────
  showItemModal = signal(false);
  itemModalMode = signal<'create' | 'edit'>('create');
  itemModalContext = signal<'create' | 'edit'>('create'); // welches Parent-Modal
  editingItemIndex = signal<number | null>(null);

  itemForm = signal<WeekPlanFormItem>({
    id: null,
    title: '',
    description: '',
    done: false,
    dueDate: '',
    createAsTask: false,
    taskId: null,
  });

  openItemModal(context: 'create' | 'edit', index?: number): void {
    this.itemModalContext.set(context);
    if (index !== undefined) {
      // Edit existing item
      const items = context === 'create' ? this.createForm().items : this.editForm().items;
      this.itemForm.set({ ...items[index] });
      this.itemModalMode.set('edit');
      this.editingItemIndex.set(index);
    } else {
      // New item
      this.itemForm.set({
        id: null,
        title: '',
        description: '',
        done: false,
        dueDate: '',
        createAsTask: false,
        taskId: null,
      });
      this.itemModalMode.set('create');
      this.editingItemIndex.set(null);
    }
    this.showItemModal.set(true);
  }

  submitItemModal(): void {
    if (!this.itemForm().title.trim()) return;
    const context = this.itemModalContext();
    const mode = this.itemModalMode();
    const item = this.itemForm();

    if (mode === 'create') {
      if (context === 'create') {
        this.createForm.update((f) => ({ ...f, items: [...f.items, item] }));
      } else {
        this.editForm.update((f) => ({ ...f, items: [...f.items, item] }));
      }
    } else {
      const index = this.editingItemIndex()!;
      if (context === 'create') {
        this.createForm.update((f) => {
          const items = [...f.items];
          items[index] = item;
          return { ...f, items };
        });
      } else {
        this.editForm.update((f) => {
          const items = [...f.items];
          items[index] = item;
          return { ...f, items };
        });
      }
    }
    this.showItemModal.set(false);
  }

  // ── Filter ─────────────────────────────────────────────────────────────────
  showFilter = signal(false);
  activeFilters = signal<FilterValues>({});

  readonly weekPlanFilterFields = computed((): FilterField[] => [
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      icon: 'flag',
      options: [
        { value: 'ACTIVE', label: 'Active', icon: 'radio_button_unchecked', color: '#43a047' },
        { value: 'COMPLETED', label: 'Completed', icon: 'check_circle', color: '#1976d2' },
        { value: 'DRAFT', label: 'Draft', icon: 'edit_note', color: '#f9a825' },
        { value: 'ABANDONED', label: 'Abandoned', icon: 'cancel', color: '#9e9e9e' },
      ],
    },
    {
      key: 'categories',
      label: 'Categories',
      type: 'multiselect-dropdown',
      icon: 'category',
      options: this.availableCategories().map((c) => ({
        value: String(c.id),
        label: c.name,
        icon: c.icon,
        color: c.color,
      })),
    },
    { key: 'startDateFrom', label: 'Start From', type: 'date', icon: 'calendar_today' },
    { key: 'startDateTo', label: 'Start To', type: 'date', icon: 'calendar_today' },
  ]);

  readonly activeFilterCount = computed(
    () =>
      Object.values(this.activeFilters()).filter((v) => {
        if (!v || v === '') return false;
        if (Array.isArray(v)) return v.length > 0;
        return true;
      }).length,
  );

  onFilterApply(values: FilterValues): void {
    this.activeFilters.set(values);
    const categoryIds = (values['categories'] as string[] | undefined)
      ?.map(Number)
      .filter((n) => !isNaN(n));
    this.weekPlanService.loadAll(this.userId, 0, {
      status: (values['status'] as WeekPlanStatus) || undefined,
      startDateFrom: (values['startDateFrom'] as string) || undefined,
      startDateTo: (values['startDateTo'] as string) || undefined,
      categoryIds: categoryIds?.length ? categoryIds : undefined,
    });
    this.showFilter.set(false);
  }

  onFilterReset(): void {
    this.activeFilters.set({});
    this.weekPlanService.loadAll(this.userId, 0);
    this.showFilter.set(false);
  }

  // ── Pagination ─────────────────────────────────────────────────────────────
  onPageChange(page: number): void {
    this.weekPlanService.loadAll(this.userId, page, this.buildFilterFromActive());
  }

  onPageSizeChange(size: number): void {
    this.weekPlanService.pageSize.set(size);
    this.weekPlanService.loadAll(this.userId, 0, this.buildFilterFromActive());
  }

  onAiClick(): void {
    this.aiAgent.open();
  }

  // ── Category Dropdown ──────────────────────────────────────────────────────
  showCatDropdown = signal(false);
  showEditCatDropdown = signal(false);

  readonly sortedCreateCategories = computed(() => {
    const cats = this.availableCategories();
    if (!Array.isArray(cats)) return [];
    const selected = this.createForm().categoryIds;
    return [...cats].sort(
      (a, b) => (selected.includes(a.id) ? 0 : 1) - (selected.includes(b.id) ? 0 : 1),
    );
  });

  readonly sortedEditCategories = computed(() => {
    const cats = this.availableCategories();
    if (!Array.isArray(cats)) return [];
    const selected = this.editForm().categoryIds;
    return [...cats].sort(
      (a, b) => (selected.includes(a.id) ? 0 : 1) - (selected.includes(b.id) ? 0 : 1),
    );
  });

  toggleCatDropdown(event: Event): void {
    event.stopPropagation();
    this.showCatDropdown.update((v) => !v);
    this.showEditCatDropdown.set(false);
  }

  toggleEditCatDropdown(event: Event): void {
    event.stopPropagation();
    this.showEditCatDropdown.update((v) => !v);
    this.showCatDropdown.set(false);
  }

  getCatDropdownLabel(categoryIds: number[]): string {
    if (!categoryIds.length) return 'Select categories...';
    const cats = this.availableCategories();
    if (!Array.isArray(cats)) return `${categoryIds.length} selected`;
    if (categoryIds.length === 1)
      return cats.find((c) => c.id === categoryIds[0])?.name ?? '1 selected';
    return `${categoryIds.length} selected`;
  }

  getSelectedCatColors(categoryIds: number[]): string[] {
    const cats = this.availableCategories();
    if (!Array.isArray(cats)) return [];
    return cats
      .filter((c) => categoryIds.includes(c.id))
      .map((c) => c.color)
      .slice(0, 3);
  }

  toggleCreateCategory(id: number): void {
    this.createForm.update((f) => ({
      ...f,
      categoryIds: f.categoryIds.includes(id)
        ? f.categoryIds.filter((i) => i !== id)
        : [...f.categoryIds, id],
    }));
  }

  toggleEditCategory(id: number): void {
    this.editForm.update((f) => ({
      ...f,
      categoryIds: f.categoryIds.includes(id)
        ? f.categoryIds.filter((i) => i !== id)
        : [...f.categoryIds, id],
    }));
  }

  // ── Task Picker ────────────────────────────────────────────────────────────
  showTaskPicker = signal<'create' | 'edit' | null>(null);
  taskSearchQuery = signal('');

  readonly filteredTasks = computed((): TaskPreview[] => {
    const q = this.taskSearchQuery().toLowerCase().trim();
    const todos = this.todoService.todos();
    return todos
      .filter((t) => t.status !== 'DONE')
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate ?? '',
        categoryColor: t.categories?.[0]?.color ?? '#757575',
        categoryIcon: t.categories?.[0]?.icon ?? 'category',
      }));
  });

  openTaskPicker(mode: 'create' | 'edit', event: Event): void {
    event.stopPropagation();
    this.showTaskPicker.update((v) => (v === mode ? null : mode));
    this.taskSearchQuery.set('');
  }

  isTaskAlreadyAdded(title: string, mode: 'create' | 'edit'): boolean {
    const items = mode === 'create' ? this.createForm().items : this.editForm().items;
    return items.some((i) => i.title === title);
  }

  addItemFromTask(task: TaskPreview, mode: 'create' | 'edit'): void {
    const newItem: WeekPlanFormItem = {
      id: null,
      title: task.title,
      description: '',
      done: false,
      dueDate: task.dueDate,
      createAsTask: false,
      taskId: task.id, // bereits verknüpfte Task
    };
    if (mode === 'create') {
      this.createForm.update((f) => ({ ...f, items: [...f.items, newItem] }));
    } else {
      this.editForm.update((f) => ({ ...f, items: [...f.items, newItem] }));
    }
  }

  // ── Task Toggle & Bulk ─────────────────────────────────────────────────────
  toggleCreateAsTask(index: number, mode: 'create' | 'edit'): void {
    if (mode === 'create') {
      this.createForm.update((f) => {
        const items = [...f.items];
        items[index] = { ...items[index], createAsTask: !items[index].createAsTask };
        return { ...f, items };
      });
    } else {
      this.editForm.update((f) => {
        const items = [...f.items];
        items[index] = { ...items[index], createAsTask: !items[index].createAsTask };
        return { ...f, items };
      });
    }
  }

  convertAllToTasks(mode: 'create' | 'edit'): void {
    const allOn = mode === 'create' ? this.createAllAsTask() : this.editAllAsTask();
    if (mode === 'create') {
      this.createForm.update((f) => ({
        ...f,
        items: f.items.map((i) => ({ ...i, createAsTask: !allOn })),
      }));
    } else {
      this.editForm.update((f) => ({
        ...f,
        items: f.items.map((i) => ({ ...i, createAsTask: !allOn })),
      }));
    }
  }

  readonly createAllAsTask = computed(
    () =>
      this.createForm().items.length > 0 && this.createForm().items.every((i) => i.createAsTask),
  );

  readonly editAllAsTask = computed(
    () => this.editForm().items.length > 0 && this.editForm().items.every((i) => i.createAsTask),
  );

  readonly createTaskCount = computed(
    () => this.createForm().items.filter((i) => i.createAsTask).length,
  );

  readonly editTaskCount = computed(
    () => this.editForm().items.filter((i) => i.createAsTask).length,
  );

  // ── Modals ─────────────────────────────────────────────────────────────────
  showCreateModal = signal(false);
  showEditModal = signal(false);
  showDeleteConfirm = signal(false);
  selectedPlan = signal<WeekPlanResponse | null>(null);
  readonly loadingPlanId = signal<number | null>(null);

  private emptyForm(): WeekPlanForm {
    return {
      title: '',
      intention: '',
      startDate: '',
      endDate: '',
      status: 'DRAFT',
      reflection: '',
      categoryIds: [],
      items: [],
    };
  }

  createForm = signal<WeekPlanForm>(this.emptyForm());
  editForm = signal<WeekPlanForm>(this.emptyForm());

  openCreate(): void {
    this.createForm.set(this.emptyForm());
    this.showCatDropdown.set(false);
    this.showTaskPicker.set(null);
    this.showCreateModal.set(true);
  }

  async submitCreate(): Promise<void> {
    if (!this.createForm().title.trim()) return;
    this.createError.set(false);
    const f = this.createForm();

    const request: WeekPlanRequest = {
      title: f.title,
      intention: f.intention || null,
      startDate: f.startDate,
      endDate: f.endDate,
      status: f.status,
      reflection: f.reflection || null,
      categoryIds: f.categoryIds,
    };

    this.weekPlanService.create(
      this.userId,
      request,
      async (created) => {
        const itemsToCreate = f.items.filter((i) => i.title.trim());
        for (const item of itemsToCreate) {
          await new Promise<void>((resolve) => {
            if (item.createAsTask) {
              const todoRequest: TodoRequest = {
                title: item.title,
                description: item.description,
                priority: 'MEDIUM',
                status: item.done ? 'DONE' : 'OPEN',
                accessType: 'PRIVATE',
                dueDate: item.dueDate || null,
                categoryIds: f.categoryIds,
              };
              this.todoService.create(
                this.userId,
                todoRequest,
                (createdTask) => {
                  this.weekPlanService.addItem(
                    this.userId,
                    created.id,
                    {
                      title: item.title,
                      description: item.description || null,
                      done: item.done,
                      dueDate: item.dueDate || null,
                      taskId: createdTask.id,
                    },
                    () => resolve(),
                    () => resolve(),
                  );
                },
                () => {
                  this.weekPlanService.addItem(
                    this.userId,
                    created.id,
                    {
                      title: item.title,
                      description: item.description || null,
                      done: item.done,
                      dueDate: item.dueDate || null,
                    },
                    () => resolve(),
                    () => resolve(),
                  );
                },
              );
            } else {
              this.weekPlanService.addItem(
                this.userId,
                created.id,
                {
                  title: item.title,
                  description: item.description || null,
                  done: item.done,
                  dueDate: item.dueDate || null,
                },
                () => resolve(),
                () => resolve(),
              );
            }
          });
        }
        this.showCreateModal.set(false);
      },
      () => this.createError.set(true),
    );
  }

  openEdit(plan: WeekPlanResponse): void {
    this.loadingPlanId.set(plan.id);
    this.showEditCatDropdown.set(false);
    this.showTaskPicker.set(null);

    this.weekPlanService.loadById(this.userId, plan.id, (loaded) => {
      this.loadingPlanId.set(null);
      this.selectedPlan.set(loaded);
      this.editForm.set({
        title: loaded.title,
        intention: loaded.intention ?? '',
        startDate: loaded.startDate ?? '',
        endDate: loaded.endDate ?? '',
        status: loaded.status,
        reflection: loaded.reflection ?? '',
        categoryIds: loaded.categories?.map((c) => c.id) ?? [],
        items:
          loaded.items?.map((i) => ({
            id: i.id,
            title: i.title,
            description: i.description ?? '',
            done: i.done,
            dueDate: i.dueDate ?? '',
            createAsTask: false,
            taskId: i.taskId ?? null,
          })) ?? [],
      });
      this.showEditModal.set(true);
    });
  }

  async submitEdit(): Promise<void> {
    if (!this.editForm().title.trim() || !this.selectedPlan()) return;
    this.editError.set(false);
    const f = this.editForm();
    const planId = this.selectedPlan()!.id;

    const nonDeletedItems = f.items.filter((i) => !i.deleted);
    const allItemsDone = nonDeletedItems.length > 0 && nonDeletedItems.every((i) => i.done);
    const autoStatus: WeekPlanStatus =
      f.status === 'ABANDONED'
        ? 'ABANDONED'
        : allItemsDone
          ? 'COMPLETED'
          : f.status === 'COMPLETED'
            ? 'ACTIVE'
            : f.status;

    const request: WeekPlanRequest = {
      title: f.title,
      intention: f.intention || null,
      startDate: f.startDate,
      endDate: f.endDate,
      status: autoStatus,
      reflection: f.reflection || null,
      categoryIds: f.categoryIds,
    };

    this.weekPlanService.update(
      this.userId,
      planId,
      request,
      async () => {
        const toDelete = f.items.filter((i) => i.deleted && i.id !== null);
        const toCreate = f.items.filter((i) => !i.deleted && i.id === null && i.title.trim());
        const toUpdate = f.items.filter((i) => !i.deleted && i.id !== null);

        const ops: Promise<void>[] = [];

        toDelete.forEach((i) => {
          ops.push(
            new Promise((resolve) => {
              this.weekPlanService.removeItem(
                this.userId,
                planId,
                i.id!,
                () => resolve(),
                () => resolve(),
              );
            }),
          );
        });

        for (const i of toCreate) {
          await new Promise<void>((resolve) => {
            if (i.createAsTask) {
              const todoRequest: TodoRequest = {
                title: i.title,
                description: i.description,
                priority: 'MEDIUM',
                status: i.done ? 'DONE' : 'OPEN',
                accessType: 'PRIVATE',
                dueDate: i.dueDate || null,
                categoryIds: f.categoryIds,
              };
              this.todoService.create(
                this.userId,
                todoRequest,
                (createdTask) => {
                  this.weekPlanService.addItem(
                    this.userId,
                    planId,
                    {
                      title: i.title,
                      description: i.description || null,
                      done: i.done,
                      dueDate: i.dueDate || null,
                      taskId: createdTask.id,
                    },
                    () => resolve(),
                    () => resolve(),
                  );
                },
                () => {
                  this.weekPlanService.addItem(
                    this.userId,
                    planId,
                    {
                      title: i.title,
                      description: i.description || null,
                      done: i.done,
                      dueDate: i.dueDate || null,
                    },
                    () => resolve(),
                    () => resolve(),
                  );
                },
              );
            } else {
              this.weekPlanService.addItem(
                this.userId,
                planId,
                {
                  title: i.title,
                  description: i.description || null,
                  done: i.done,
                  dueDate: i.dueDate || null,
                },
                () => resolve(),
                () => resolve(),
              );
            }
          });
        }

        toUpdate.forEach((i) => {
          ops.push(
            new Promise((resolve) => {
              this.weekPlanService.updateItem(
                this.userId,
                planId,
                i.id!,
                {
                  title: i.title,
                  description: i.description || null,
                  done: i.done,
                  dueDate: i.dueDate || null,
                  taskId: i.taskId ?? null,
                },
                () => resolve(),
                () => resolve(),
              );
            }),
          );
        });

        await Promise.all(ops);

        this.weekPlanService.loadById(this.userId, planId, (final) => {
          this.selectedPlan.set(final);
          this.weekPlanService.weekPlans.update((list) =>
            list.map((w) => (w.id === planId ? final : w)),
          );
          this.showEditModal.set(false);
        });
      },
      () => this.editError.set(true),
    );
  }

  openDeleteConfirm(): void {
    this.showEditModal.set(false);
    this.showDeleteConfirm.set(true);
  }

  confirmDelete(): void {
    if (!this.selectedPlan()) return;
    this.deleteError.set(false);

    this.weekPlanService.delete(
      this.userId,
      this.selectedPlan()!.id,
      () => {
        this.showDeleteConfirm.set(false);
        this.selectedPlan.set(null);
      },
      () => this.deleteError.set(true),
    );
  }

  // ── Item Helpers ───────────────────────────────────────────────────────────
  addItemToCreate(): void {
    this.openItemModal('create');
  }

  addItemToEdit(): void {
    this.openItemModal('edit');
  }

  removeItemFromCreate(index: number): void {
    this.createForm.update((f) => ({ ...f, items: f.items.filter((_, i) => i !== index) }));
  }

  removeItemFromEdit(index: number): void {
    const item = this.editForm().items[index];
    if (item.id === null) {
      this.editForm.update((f) => ({ ...f, items: f.items.filter((_, i) => i !== index) }));
    } else {
      this.editForm.update((f) => {
        const items = [...f.items];
        items[index] = { ...items[index], deleted: true };
        return { ...f, items };
      });
    }
  }

  updateCreateItem(index: number, field: string, value: any): void {
    this.createForm.update((f) => {
      const items = [...f.items];
      items[index] = { ...items[index], [field]: value };
      return { ...f, items };
    });
  }

  updateEditItem(index: number, field: string, value: any): void {
    this.editForm.update((f) => {
      const items = [...f.items];
      items[index] = { ...items[index], [field]: value };
      return { ...f, items };
    });
  }

  // ── Toggle Item Done (sofort) ──────────────────────────────────────────────
  toggleItemDone(index: number): void {
    const item = this.editForm().items[index];
    const planId = this.selectedPlan()?.id;
    if (!item.id || !planId) {
      this.updateEditItem(index, 'done', !item.done);
      return;
    }

    this.weekPlanService.toggleItem(
      this.userId,
      planId,
      item.id,
      (updated) => {
        const updatedItem = updated.items.find((i) => i.id === item.id);
        if (updatedItem) {
          this.updateEditItem(index, 'done', updatedItem.done);
        }
        this.weekPlanService.weekPlans.update((list) =>
          list.map((w) => (w.id === planId ? updated : w)),
        );
      },
      () => {},
    );
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  getStatusLabel(status: WeekPlanStatus): string {
    return { ACTIVE: 'Active', COMPLETED: 'Completed', DRAFT: 'Draft', ABANDONED: 'Abandoned' }[
      status
    ];
  }

  getStatusClass(status: WeekPlanStatus): string {
    return {
      ACTIVE: 'status--active',
      COMPLETED: 'status--completed',
      DRAFT: 'status--draft',
      ABANDONED: 'status--abandoned',
    }[status];
  }

  getStatusIcon(status: WeekPlanStatus): string {
    return {
      ACTIVE: 'radio_button_unchecked',
      COMPLETED: 'check_circle',
      DRAFT: 'edit_note',
      ABANDONED: 'cancel',
    }[status];
  }

  getProgressLabel(status: WeekPlanStatus): string {
    return { ACTIVE: 'Progress', COMPLETED: 'Completed', DRAFT: 'Items', ABANDONED: 'Done' }[
      status
    ];
  }

  getProgressPercent(done: number, total: number): number {
    if (!total) return 0;
    return Math.round((done / total) * 100);
  }

  formatDate(dateStr: string | null): string {
    if (!dateStr) return '—';
    return new Date(dateStr + 'T00:00:00')
      .toLocaleString('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
      .toUpperCase();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.showCatDropdown.set(false);
    this.showEditCatDropdown.set(false);
    this.showTaskPicker.set(null);
  }

  ngOnInit(): void {
    this.weekPlanService.loadAll(this.userId);
    this.categoryService.loadAllFlat(this.userId);
    this.todoService.loadAll(this.userId);
  }

  private buildFilterFromActive(): WeekPlanFilter {
    const v = this.activeFilters();
    const categoryIds = (v['categories'] as string[] | undefined)
      ?.map(Number)
      .filter((n) => !isNaN(n));
    return {
      status: (v['status'] as WeekPlanStatus) || undefined,
      startDateFrom: (v['startDateFrom'] as string) || undefined,
      startDateTo: (v['startDateTo'] as string) || undefined,
      categoryIds: categoryIds?.length ? categoryIds : undefined,
    };
  }
}
