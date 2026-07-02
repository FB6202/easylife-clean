import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import {
  WeekPlanResponse,
  WeekPlanFilter,
  WeekPlanRequest,
  WeekPlanItemRequest,
} from '../models/weekplan.model';
import { PageResponse } from '../models/todo.model';

@Injectable({ providedIn: 'root' })
export class WeekPlanService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly base = `${environment.apiUrl}/api/v1/weekplans`;

  readonly weekPlans = signal<WeekPlanResponse[]>([]);
  readonly selectedPlan = signal<WeekPlanResponse | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly currentPage = signal(0);
  readonly pageSize = signal(10);

  readonly activeCount = computed(
    () => this.weekPlans().filter((w) => w.status === 'ACTIVE').length,
  );
  readonly completedCount = computed(
    () => this.weekPlans().filter((w) => w.status === 'COMPLETED').length,
  );
  readonly draftCount = computed(() => this.weekPlans().filter((w) => w.status === 'DRAFT').length);

  // ── loadAll ────────────────────────────────────────────────────────────────
  loadAll(userId: number, page = 0, filter: WeekPlanFilter = {}): void {
    this.loading.set(true);

    let params = new HttpParams()
      .set('userId', userId)
      .set('page', page)
      .set('size', this.pageSize());

    if (filter.status) params = params.set('status', filter.status);
    if (filter.startDateFrom) params = params.set('startDateFrom', filter.startDateFrom);
    if (filter.startDateTo) params = params.set('startDateTo', filter.startDateTo);
    if (filter.categoryIds?.length) {
      filter.categoryIds.forEach((id) => (params = params.append('categoryIds', id)));
    }

    this.http
      .get<PageResponse<WeekPlanResponse>>(this.base, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.weekPlans.set(res.content);
          this.totalPages.set(res.totalPages ?? 0);
          this.totalElements.set(res.totalElements ?? 0);
          this.currentPage.set(res.page ?? 0);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  // ── loadById ───────────────────────────────────────────────────────────────
  loadById(userId: number, id: number, onSuccess?: (plan: WeekPlanResponse) => void): void {
    this.loading.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .get<WeekPlanResponse>(`${this.base}/${id}`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plan) => {
          this.selectedPlan.set(plan);
          this.loading.set(false);
          onSuccess?.(plan);
        },
        error: () => this.loading.set(false),
      });
  }

  // ── loadDashboard ──────────────────────────────────────────────────────────
  loadDashboard(userId: number, onSuccess?: (plan: WeekPlanResponse | null) => void): void {
    const params = new HttpParams().set('userId', userId);

    this.http
      .get<WeekPlanResponse>(`${this.base}/dashboard`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plan) => onSuccess?.(plan),
        error: () => onSuccess?.(null),
      });
  }

  // ── create ─────────────────────────────────────────────────────────────────
  create(
    userId: number,
    request: WeekPlanRequest,
    onSuccess: (created: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .post<WeekPlanResponse>(this.base, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.weekPlans.update((list) => [created, ...list]);
          this.totalElements.update((n) => n + 1);
          this.saving.set(false);
          onSuccess(created);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── update ─────────────────────────────────────────────────────────────────
  update(
    userId: number,
    id: number,
    request: WeekPlanRequest,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .put<WeekPlanResponse>(`${this.base}/${id}`, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === id ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── delete ─────────────────────────────────────────────────────────────────
  delete(userId: number, id: number, onSuccess: () => void, onError: () => void): void {
    this.deleting.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .delete<void>(`${this.base}/${id}`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.weekPlans.update((list) => list.filter((w) => w.id !== id));
          this.totalElements.update((n) => Math.max(0, n - 1));
          this.deleting.set(false);
          onSuccess();
        },
        error: () => {
          this.deleting.set(false);
          onError();
        },
      });
  }

  // ── updateStatus ───────────────────────────────────────────────────────────
  updateStatus(
    userId: number,
    id: number,
    status: string,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId).set('status', status);

    this.http
      .patch<WeekPlanResponse>(`${this.base}/${id}/status`, null, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === id ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── updateReflection ───────────────────────────────────────────────────────
  updateReflection(
    userId: number,
    id: number,
    reflection: string,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .patch<WeekPlanResponse>(`${this.base}/${id}/reflection`, reflection, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === id ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── addItem ────────────────────────────────────────────────────────────────
  addItem(
    userId: number,
    weekPlanId: number,
    request: WeekPlanItemRequest,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .post<WeekPlanResponse>(`${this.base}/${weekPlanId}/items`, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === weekPlanId ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── updateItem ─────────────────────────────────────────────────────────────
  updateItem(
    userId: number,
    weekPlanId: number,
    itemId: number,
    request: WeekPlanItemRequest,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .put<WeekPlanResponse>(`${this.base}/${weekPlanId}/items/${itemId}`, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === weekPlanId ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── toggleItem ─────────────────────────────────────────────────────────────
  toggleItem(
    userId: number,
    weekPlanId: number,
    itemId: number,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .patch<WeekPlanResponse>(`${this.base}/${weekPlanId}/items/${itemId}/toggle`, null, {
        params,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === weekPlanId ? updated : w)));
          this.saving.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.saving.set(false);
          onError();
        },
      });
  }

  // ── removeItem ─────────────────────────────────────────────────────────────
  removeItem(
    userId: number,
    weekPlanId: number,
    itemId: number,
    onSuccess: (updated: WeekPlanResponse) => void,
    onError: () => void,
  ): void {
    this.deleting.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .delete<WeekPlanResponse>(`${this.base}/${weekPlanId}/items/${itemId}`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.weekPlans.update((list) => list.map((w) => (w.id === weekPlanId ? updated : w)));
          this.deleting.set(false);
          onSuccess(updated);
        },
        error: () => {
          this.deleting.set(false);
          onError();
        },
      });
  }
}
