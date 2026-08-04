import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import {
  NotificationResponse,
  NotificationRequest,
  NotificationFilter,
} from '../models/notification.model';
import { PageResponse } from '../models/todo.model';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly base = `${environment.apiUrl}/api/v1/notifications`;

  private readonly http = inject(HttpClient);

  private readonly destroyRef = inject(DestroyRef);

  readonly notifications = signal<NotificationResponse[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly currentPage = signal(0);
  readonly pageSize = signal(20);
  readonly unreadCount = signal(0);

  readonly unreadNotifications = computed(() => this.notifications().filter((n) => !n.alreadyRead));

  loadAll(userId: number, page = 0, filter: NotificationFilter = {}): void {
    this.loading.set(true);

    let params = new HttpParams()
      .set('userId', userId)
      .set('page', page)
      .set('size', this.pageSize());

    if (filter.type) params = params.set('type', filter.type);
    if (filter.channel) params = params.set('channel', filter.channel);
    if (filter.referenceType) params = params.set('referenceType', filter.referenceType);
    if (filter.alreadyRead !== undefined)
      params = params.set('alreadyRead', String(filter.alreadyRead));

    this.http
      .get<PageResponse<NotificationResponse>>(this.base, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.notifications.set(res.content);
          this.totalPages.set(res.totalPages ?? 0);
          this.totalElements.set(res.totalElements ?? 0);
          this.currentPage.set(res.page ?? 0);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });
  }

  loadUnreadCount(userId: number): void {
    const params = new HttpParams().set('userId', userId);
    this.http
      .get<number>(`${this.base}/unread/count`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (count) => this.unreadCount.set(count), error: () => {} });
  }

  // ── create ─────────────────────────────────────────────────────────────────
  create(
    userId: number,
    request: NotificationRequest,
    onSuccess: (created: NotificationResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .post<NotificationResponse>(this.base, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.notifications.update((list) => [created, ...list]);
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
    request: NotificationRequest,
    onSuccess: (updated: NotificationResponse) => void,
    onError: () => void,
  ): void {
    this.saving.set(true);
    const params = new HttpParams().set('userId', userId);

    this.http
      .put<NotificationResponse>(`${this.base}/${id}`, request, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.notifications.update((list) => list.map((n) => (n.id === id ? updated : n)));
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
          this.notifications.update((list) => list.filter((n) => n.id !== id));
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

  // ── markAsRead ─────────────────────────────────────────────────────────────
  markAsRead(
    userId: number,
    id: number,
    onSuccess: (updated: NotificationResponse) => void,
    onError: () => void,
  ): void {
    const params = new HttpParams().set('userId', userId);

    this.http
      .patch<NotificationResponse>(`${this.base}/${id}/read`, null, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.notifications.update((list) => list.map((n) => (n.id === id ? updated : n)));
          this.unreadCount.update((c) => Math.max(0, c - 1));
          onSuccess(updated);
        },
        error: () => onError(),
      });
  }

  // ── markAllAsRead ──────────────────────────────────────────────────────────
  markAllAsRead(userId: number, onSuccess: () => void, onError: () => void): void {
    const params = new HttpParams().set('userId', userId);

    this.http
      .patch<void>(`${this.base}/read-all`, null, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notifications.update((list) => list.map((n) => ({ ...n, alreadyRead: true })));
          this.unreadCount.set(0);
          onSuccess();
        },
        error: () => onError(),
      });
  }
}
