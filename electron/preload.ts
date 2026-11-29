import { contextBridge, ipcRenderer } from "electron";

export interface DesktopSyncSettings {
  autostartAtBoot: boolean;
  startMinimizedToTray: boolean;
  trayNotificationsEnabled: boolean;
}

export interface DesktopRuntimeInfo {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  isPackaged: boolean;
}

const sentinelDesktopApi = {
  getRuntimeInfo: (): Promise<DesktopRuntimeInfo> =>
    ipcRenderer.invoke("sentinel:get-runtime-info"),
  syncSettings: (settings: DesktopSyncSettings): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke("sentinel:sync-settings", settings),
  notify: (title: string, body: string): Promise<void> =>
    ipcRenderer.invoke("sentinel:notify", { title, body }),
  minimizeToTray: (): Promise<void> =>
    ipcRenderer.invoke("sentinel:minimize-to-tray"),
};

contextBridge.exposeInMainWorld("sentinelDesktop", sentinelDesktopApi);
