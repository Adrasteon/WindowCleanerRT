export interface DesktopRuntimeInfo {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  isPackaged: boolean;
}

export interface DesktopSyncSettings {
  autostartAtBoot: boolean;
  startMinimizedToTray: boolean;
  trayNotificationsEnabled: boolean;
}

export interface SentinelDesktopBridge {
  getRuntimeInfo: () => Promise<DesktopRuntimeInfo>;
  syncSettings: (settings: DesktopSyncSettings) => Promise<{ ok: boolean }>;
  notify: (title: string, body: string) => Promise<void>;
  minimizeToTray: () => Promise<void>;
}

declare global {
  interface Window {
    sentinelDesktop?: SentinelDesktopBridge;
  }
}
