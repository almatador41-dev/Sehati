export interface DeviceLocationResult {
  latitude: number;
  longitude: number;
  isFromGps: boolean;
}

export { SehatiApiException, SehatiApiService } from './sehatiApi';

const REMINDERS_KEY = 'sehati_active_reminders';
let inMemoryBearerToken: string | null = null;

/**
 * In-memory Bearer token store (never persisted to localStorage/sessionStorage).
 */
export const SecureSessionStore = {
  saveToken(token: string): void {
    inMemoryBearerToken = token.trim() || null;
  },

  readToken(): string | null {
    return inMemoryBearerToken;
  },

  clearToken(): void {
    inMemoryBearerToken = null;
  },
};

/**
 * Browser counterpart of SehatiLocationService with high-accuracy GPS
 * and graceful fallback to 33.7600, 44.6300 (Baqubah, Diyala).
 */
export const SehatiLocationService = {
  async getCurrentOrFallbackLocation(
    fallbackLat = 33.76,
    fallbackLng = 44.63,
  ): Promise<DeviceLocationResult> {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return { latitude: fallbackLat, longitude: fallbackLng, isFromGps: false };
    }

    return new Promise((resolve) => {
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              isFromGps: true,
            });
          },
          () => {
            resolve({
              latitude: fallbackLat,
              longitude: fallbackLng,
              isFromGps: false,
            });
          },
          {
            enableHighAccuracy: true,
            timeout: 7000,
            maximumAge: 30000,
          },
        );
      } catch {
        resolve({ latitude: fallbackLat, longitude: fallbackLng, isFromGps: false });
      }
    });
  },
};

export interface LocalReminderPayload {
  id: number;
  title: string;
  body: string;
  createdAt: string;
}

/**
 * Browser counterpart of SehatiNotificationService ('sehati_med_reminders').
 */
export const SehatiNotificationService = {
  channelId: 'sehati_med_reminders',
  channelName: 'منبهات العلاج • صحتي',
  initialized: false,

  async init(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      this.initialized = true;
      return 'unsupported';
    }
    if (Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        this.initialized = true;
        return perm;
      } catch {
        this.initialized = true;
        return Notification.permission;
      }
    }
    this.initialized = true;
    return Notification.permission;
  },

  async showImmediateReminder(params: {
    id: number;
    title: string;
    body: string;
  }): Promise<boolean> {
    const perm = await this.init();
    this.recordScheduledReminder(params);

    if (perm === 'granted' && typeof window !== 'undefined' && 'Notification' in window) {
      try {
        new Notification(params.title, {
          body: params.body,
          tag: `sehati-${params.id}`,
        });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  },

  cancelReminder(id: number): void {
    try {
      const existing = this.getRecordedReminders();
      const filtered = existing.filter((r) => r.id !== id);
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(filtered));
    } catch {
      // Ignore storage errors
    }
  },

  getRecordedReminders(): LocalReminderPayload[] {
    try {
      const raw = localStorage.getItem(REMINDERS_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as LocalReminderPayload[];
    } catch {
      return [];
    }
  },

  recordScheduledReminder(params: { id: number; title: string; body: string }): void {
    try {
      const existing = this.getRecordedReminders().filter((r) => r.id !== params.id);
      const next: LocalReminderPayload = {
        ...params,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(REMINDERS_KEY, JSON.stringify([next, ...existing].slice(0, 12)));
    } catch {
      // Ignore storage errors
    }
  },
};
