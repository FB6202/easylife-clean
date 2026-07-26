import { Component, signal, inject, computed, effect, OnInit, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService } from '../../core/services/theme';
import {
  RouterModule,
  Router,
  ActivatedRoute,
  NavigationStart,
  NavigationEnd,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { SettingsModalComponent } from '../../shared/components/settings-modal/settings-modal';
import { UserService } from '../../core/services/user-service';
import { environment } from '../../../environments/environment';
import { AiAgentWidgetComponent } from '../../shared/components/ai-agent/ai-agent';

@Component({
  selector: 'app-workspace-layout',
  imports: [CommonModule, RouterModule, SettingsModalComponent, AiAgentWidgetComponent],
  templateUrl: './workspace-layout.html',
  styleUrl: './workspace-layout.scss',
})
export class WorkspaceLayoutComponent implements OnInit {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly themeService = inject(ThemeService);

  sidebarCollapsed = signal(false);
  showSettings = signal(false);
  readonly navigatingTo = signal<string | null>(null);

  // ── User ───────────────────────────────────────────────
  readonly currentUser = this.userService.currentUser;

  readonly displayName = computed(
    () => this.currentUser()?.profile?.firstname ?? this.currentUser()?.username ?? 'there',
  );

  readonly username = this.route.snapshot.paramMap.get('username') ?? 'user';

  // ── Nav Items ──────────────────────────────────────────
  readonly managementItems = [
    { route: 'dashboard', label: 'Dashboard', icon: 'grid_view' },
    { route: 'tasks', label: 'Tasks', icon: 'check_circle' },
    { route: 'categories', label: 'Categories', icon: 'category' },
    { route: 'goals', label: 'Goals', icon: 'flag' },
    { route: 'calendar', label: 'Calendar', icon: 'calendar_month' },
    { route: 'documents', label: 'Documents', icon: 'description' },
    { route: 'my-week', label: 'My Week', icon: 'view_week' },
    { route: 'journal', label: 'Journal', icon: 'menu_book' },
  ];

  readonly accountItems = [
    { route: 'profile', label: 'Profile', icon: 'person', badge: false },
    { route: 'network', label: 'People', icon: 'people', badge: false },
    { route: 'following', label: 'Network', icon: 'person_add', badge: false },
    { route: 'notifications', label: 'Notifications', icon: 'notifications', badge: true },
  ];

  readonly unreadNotificationCount = signal(0);

  constructor() {
    effect(() => {
      const theme = this.currentUser()?.settings?.webColorTheme;
      if (theme) {
        this.themeService.setTheme(theme as 'LIGHT' | 'DARK' | 'SYSTEM');
      }
    });
  }

  // ── Lifecycle ──────────────────────────────────────────
  ngOnInit(): void {
    if (!this.userService.currentUser()) {
      this.userService.loadById(environment.userId);
    }

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((e) => {
      if (e instanceof NavigationStart) {
        const segment = e.url.split('/').pop() ?? null;
        this.navigatingTo.set(segment);
      }
      if (e instanceof NavigationEnd) {
        this.navigatingTo.set(null);
      }
    });
  }

  // ── Methods ────────────────────────────────────────────
  toggleSidebar(): void {
    this.sidebarCollapsed.update((v) => !v);
  }

  navigateToProfile(section?: string): void {
    this.router.navigate([`/workspace/${this.username}/profile`]).then(() => {
      if (section) {
        setTimeout(() => {
          const el = document.getElementById(section);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      }
    });
  }

  onSettingsNavigate(event: { path: string; section?: string }): void {
    this.showSettings.set(false);
    if (event.section) {
      this.navigateToProfile(event.section);
    } else {
      this.router.navigate([`/workspace/${this.username}/${event.path}`]);
    }
  }

  onSettingsSave(settings: {
    language: string;
    webColorTheme: string;
    mobileColorTheme: string;
    emailNotifications: boolean;
    pushNotifications: boolean;
  }): void {
    const user = this.currentUser();
    if (!user?.settings) {
      this.showSettings.set(false);
      return;
    }

    const s = user.settings;
    this.userService.updateSettings(user.id, {
      language: settings.language,
      webColorTheme: settings.webColorTheme,
      mobileColorTheme: settings.mobileColorTheme,
      emailNotifications: settings.emailNotifications,
      pushNotifications: settings.pushNotifications,
      widgetTasksEnabled: s.widgetTasksEnabled,
      widgetCalendarEnabled: s.widgetCalendarEnabled,
      widgetGoalsEnabled: s.widgetGoalsEnabled,
      widgetWeekplanEnabled: s.widgetWeekplanEnabled,
      widgetCategoriesEnabled: s.widgetCategoriesEnabled,
      widgetNotificationsEnabled: s.widgetNotificationsEnabled,
      widgetJournalEnabled: s.widgetJournalEnabled,
      widgetNetworkEnabled: s.widgetNetworkEnabled,
      widgetFollowingEnabled: s.widgetFollowingEnabled,
    });

    this.showSettings.set(false);
  }
}
