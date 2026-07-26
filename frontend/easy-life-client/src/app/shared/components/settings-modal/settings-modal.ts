import { Component, output, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ThemeService, ColorTheme } from '../../../core/services/theme';
import { UserService } from '../../../core/services/user-service';

type Language = 'DE' | 'EN';

interface UserSettings {
  language: Language;
  webColorTheme: ColorTheme;
  mobileColorTheme: ColorTheme;
  emailNotifications: boolean;
  pushNotifications: boolean;
}

@Component({
  selector: 'app-settings-modal',
  imports: [CommonModule, FormsModule],
  templateUrl: './settings-modal.html',
  styleUrl: './settings-modal.scss',
})
export class SettingsModalComponent {
  private readonly themeService = inject(ThemeService);
  private readonly userService = inject(UserService);

  readonly close = output<void>();
  readonly navigateTo = output<{ path: string; section?: string }>();

  readonly saving = this.userService.saving;

  readonly settings = signal<UserSettings>({
    language: 'EN',
    webColorTheme: 'LIGHT',
    mobileColorTheme: 'SYSTEM',
    emailNotifications: true,
    pushNotifications: false,
  });

  readonly themes: { value: ColorTheme; label: string; icon: string }[] = [
    { value: 'LIGHT', label: 'Light', icon: 'light_mode' },
    { value: 'DARK', label: 'Dark', icon: 'dark_mode' },
    { value: 'SYSTEM', label: 'System', icon: 'brightness_auto' },
  ];

  readonly languages: { value: Language; label: string; flag: string }[] = [
    { value: 'EN', label: 'English', flag: '🇬🇧' },
    { value: 'DE', label: 'Deutsch', flag: '🇩🇪' },
  ];

  constructor() {
    const s = this.userService.currentUser()?.settings;
    this.settings.set({
      language: (s?.language as Language) ?? 'EN',
      webColorTheme: (s?.webColorTheme as ColorTheme) ?? this.themeService.currentTheme(),
      mobileColorTheme: (s?.mobileColorTheme as ColorTheme) ?? 'SYSTEM',
      emailNotifications: s?.emailNotifications ?? true,
      pushNotifications: s?.pushNotifications ?? false,
    });
  }

  setWebTheme(theme: ColorTheme) {
    this.settings.update((s) => ({ ...s, webColorTheme: theme }));
    this.themeService.setTheme(theme);
  }

  setMobileTheme(theme: ColorTheme) {
    this.settings.update((s) => ({ ...s, mobileColorTheme: theme }));
  }

  setLanguage(lang: Language) {
    this.settings.update((s) => ({ ...s, language: lang }));
  }

  toggleEmail() {
    this.settings.update((s) => ({ ...s, emailNotifications: !s.emailNotifications }));
  }

  togglePush() {
    this.settings.update((s) => ({ ...s, pushNotifications: !s.pushNotifications }));
  }

  async onSave() {
    const user = this.userService.currentUser();
    if (!user?.settings) {
      this.close.emit();
      return;
    }

    const cur = this.settings();
    const existing = user.settings;

    const ok = await this.userService.updateSettings(user.id, {
      language: cur.language,
      webColorTheme: cur.webColorTheme,
      mobileColorTheme: cur.mobileColorTheme,
      emailNotifications: cur.emailNotifications,
      pushNotifications: cur.pushNotifications,
      widgetTasksEnabled: existing.widgetTasksEnabled,
      widgetCalendarEnabled: existing.widgetCalendarEnabled,
      widgetGoalsEnabled: existing.widgetGoalsEnabled,
      widgetWeekplanEnabled: existing.widgetWeekplanEnabled,
      widgetCategoriesEnabled: existing.widgetCategoriesEnabled,
      widgetNotificationsEnabled: existing.widgetNotificationsEnabled,
      widgetJournalEnabled: existing.widgetJournalEnabled,
      widgetNetworkEnabled: existing.widgetNetworkEnabled,
      widgetFollowingEnabled: existing.widgetFollowingEnabled,
    });

    if (ok) {
      this.close.emit();
    }
  }

  onClose() {
    this.close.emit();
  }
  onEditProfile() {
    this.navigateTo.emit({ path: 'profile', section: 'section-profile' });
  }
  onSecurity() {
    this.navigateTo.emit({ path: 'profile', section: 'section-security' });
  }
  onBilling() {
    this.navigateTo.emit({ path: 'profile', section: 'section-billing' });
  }
}
