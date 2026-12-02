import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { settleWithin } from '@societyos/mobile-core';

import { api } from '../lib/api';

/** Same bound as the session read: the boot gate waits on settings too. */
const HYDRATE_BUDGET_MS = 8000;

/**
 * Local pref key → backend notification-category key. Only keys with a true
 * backend equivalent are synced; the others (reviews, leave) gate UI badges
 * only. Push opt-out happens server-side via `notification_preferences` —
 * `tasks` and `announcements` here keep the lockscreen quiet for those
 * categories.
 */
const BACKEND_CATEGORY_MAP: Partial<Record<keyof NotificationPrefs, string>> = {
  tasks: 'staff_tasks',
  announcements: 'notices',
  // Its own category, so turning it off no longer overrides the Tasks toggle.
  helpRequests: 'staff_help_requests',
};

let prefSyncTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Best-effort debounced sync of local prefs → backend. Failures are swallowed
 * (network blips can't roll back a user toggle without confusing them).
 */
function scheduleBackendSync(prefs: NotificationPrefs) {
  if (prefSyncTimer) clearTimeout(prefSyncTimer);
  prefSyncTimer = setTimeout(() => {
    const payload: { category: string; enabled: boolean }[] = [];
    for (const [key, category] of Object.entries(BACKEND_CATEGORY_MAP) as [
      keyof NotificationPrefs,
      string,
    ][]) {
      payload.push({ category, enabled: prefs[key] });
    }
    if (payload.length === 0) return;
    api.patch('/notifications/preferences', { prefs: payload }).catch(() => {});
  }, 500);
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface NotificationPrefs {
  tasks: boolean;
  reviews: boolean;
  leave: boolean;
  announcements: boolean;
  helpRequests: boolean;
}

export interface BadgeCounts {
  tasks: number;
  reviews: number;
  helpRequests: number;
}

interface SettingsState {
  theme: ThemeMode;
  largeText: boolean;
  dataSaver: boolean;
  biometricEnabled: boolean;
  autoLockMinutes: number;
  notifications: NotificationPrefs;
  badges: BadgeCounts;
  hydrated: boolean;
  /** True once the legacy 'system' → 'light' default migration has run. */
  themeMigrated: boolean;

  setTheme: (t: ThemeMode) => Promise<void>;
  setLargeText: (v: boolean) => Promise<void>;
  setDataSaver: (v: boolean) => Promise<void>;
  setBiometricEnabled: (v: boolean) => Promise<void>;
  setAutoLockMinutes: (n: number) => Promise<void>;
  setNotificationPref: (key: keyof NotificationPrefs, v: boolean) => Promise<void>;
  setBadge: (key: keyof BadgeCounts, n: number) => void;
  hydrate: () => Promise<void>;
}

const KEY = 'settings_v1';
const BIO_KEY = 'biometric_enabled';

const defaultNotifications: NotificationPrefs = {
  tasks: true,
  reviews: true,
  leave: true,
  announcements: true,
  helpRequests: true,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  // Default to light. Earlier we used 'system' which inherits the phone's
  // dark/light setting — many test devices are on dark, so first-launch
  // showed the app in dark even though most staff prefer light. Users can
  // still pick System/Dark from Settings → Theme.
  theme: 'light',
  largeText: false,
  dataSaver: false,
  biometricEnabled: false,
  autoLockMinutes: 5,
  notifications: defaultNotifications,
  badges: { tasks: 0, reviews: 0, helpRequests: 0 },
  hydrated: false,
  themeMigrated: false,

  setTheme: async (theme) => {
    set({ theme });
    await persist(get());
  },
  setLargeText: async (largeText) => {
    set({ largeText });
    await persist(get());
  },
  setDataSaver: async (dataSaver) => {
    set({ dataSaver });
    await persist(get());
  },
  setBiometricEnabled: async (v) => {
    set({ biometricEnabled: v });
    await SecureStore.setItemAsync(BIO_KEY, v ? '1' : '0');
  },
  setAutoLockMinutes: async (autoLockMinutes) => {
    set({ autoLockMinutes });
    await persist(get());
  },
  setNotificationPref: async (key, v) => {
    const next = { ...get().notifications, [key]: v };
    set({ notifications: next });
    await persist(get());
    scheduleBackendSync(next);
  },
  setBadge: (key, n) => {
    set({ badges: { ...get().badges, [key]: n } });
  },
  hydrate: async () => {
    if (get().hydrated) return;
    // Never rejects and never hangs: a corrupt record or a Keystore that does
    // not answer leaves the defaults in place, and boot carries on.
    const [raw, bio] = await Promise.all([
      settleWithin(AsyncStorage.getItem(KEY), HYDRATE_BUDGET_MS, null),
      settleWithin(SecureStore.getItemAsync(BIO_KEY), HYDRATE_BUDGET_MS, null),
    ]);
    try {
      if (raw) {
        const parsed = JSON.parse(raw);
        // Migration: every install before the "default to light" change
        // persisted theme 'system' (the old default), which renders dark on
        // dark-mode phones. That value is coerced to 'light' ONCE so existing
        // users land on the new default without digging through Settings.
        //
        // The `themeMigrated` marker is what makes it once. Without it the
        // coercion re-ran on every hydrate, so a user who deliberately chose
        // "System" in Settings had it silently reverted to Light on the next
        // app start — the option was effectively unselectable.
        const migrated = parsed.themeMigrated === true;
        const persistedTheme: ThemeMode = migrated
          ? (parsed.theme ?? 'light')
          : parsed.theme === 'system'
            ? 'light'
            : (parsed.theme ?? 'light');
        set({
          theme: persistedTheme,
          themeMigrated: true,
          largeText: !!parsed.largeText,
          dataSaver: !!parsed.dataSaver,
          autoLockMinutes: parsed.autoLockMinutes ?? 5,
          notifications: { ...defaultNotifications, ...(parsed.notifications ?? {}) },
        });
      }
    } catch {
      /* corrupt settings record: keep the defaults */
    }
    set({ biometricEnabled: bio === '1', hydrated: true, themeMigrated: true });
  },
}));

async function persist(s: SettingsState) {
  try {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        theme: s.theme,
        themeMigrated: true,
        largeText: s.largeText,
        dataSaver: s.dataSaver,
        autoLockMinutes: s.autoLockMinutes,
        notifications: s.notifications,
      }),
    );
  } catch {
    // Persisting settings is best-effort: a failed write leaves the in-memory
    // store correct for this session and the next write retries. Nothing the
    // user can act on, so no surfaced error.
  }
}
