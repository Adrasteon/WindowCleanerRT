import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  shell,
  Tray,
} from "electron";
import type http from "node:http";
import path from "node:path";
import { startServer } from "../server";

interface DesktopSyncSettings {
  autostartAtBoot: boolean;
  startMinimizedToTray: boolean;
  trayNotificationsEnabled: boolean;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let embeddedServer: http.Server | null = null;
let serverUrl = "http://127.0.0.1:3000";
let isQuitting = false;
let desktopSettings: DesktopSyncSettings = {
  autostartAtBoot: false,
  startMinimizedToTray: false,
  trayNotificationsEnabled: true,
};

function getAppRootDir(): string {
  return app.isPackaged
    ? app.getAppPath()
    : path.resolve(__dirname, "..");
}

function getResourcePath(fileName: string): string {
  const root = getAppRootDir();
  return path.join(root, "electron", "resources", fileName);
}

function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function showOrFocusWindow(): void {
  if (!mainWindow) {
    void createMainWindow(false);
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function createTray(): void {
  if (tray) return;
  const iconPath = getResourcePath("tray.png");
  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon.resize({ width: 16, height: 16 }));
  tray.setToolTip("SentinelProc — AI-Assisted Process Manager");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open SentinelProc",
      click: () => showOrFocusWindow(),
    },
    {
      label: "Hide to System Tray",
      click: () => mainWindow?.hide(),
    },
    { type: "separator" },
    {
      label: "Quit SentinelProc",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on("click", () => showOrFocusWindow());
  tray.on("double-click", () => showOrFocusWindow());
}

async function createMainWindow(startMinimized: boolean): Promise<void> {
  const windowIconPath = getResourcePath("icon.png");
  const preloadPath = path.join(__dirname, "preload.cjs");

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    show: !startMinimized,
    title: "SentinelProc — AI-Assisted Windows Process Manager",
    backgroundColor: "#0B1120",
    icon: windowIconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    try {
      const targetOrigin = new URL(targetUrl).origin;
      const appOrigin = new URL(serverUrl).origin;
      if (targetOrigin !== appOrigin) {
        event.preventDefault();
        if (isAllowedExternalUrl(targetUrl)) {
          void shell.openExternal(targetUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting && desktopSettings.startMinimizedToTray && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(serverUrl);
}

function registerIpcHandlers(): void {
  ipcMain.handle("sentinel:get-runtime-info", () => {
    return {
      isDesktop: true,
      platform: process.platform,
      appVersion: app.getVersion(),
      isPackaged: app.isPackaged,
    };
  });

  ipcMain.handle(
    "sentinel:sync-settings",
    (_event, payload: Partial<DesktopSyncSettings>) => {
      const next: DesktopSyncSettings = {
        autostartAtBoot: Boolean(payload?.autostartAtBoot),
        startMinimizedToTray: Boolean(payload?.startMinimizedToTray),
        trayNotificationsEnabled:
          payload?.trayNotificationsEnabled !== undefined
            ? Boolean(payload.trayNotificationsEnabled)
            : true,
      };
      desktopSettings = next;

      if (app.isPackaged && (process.platform === "win32" || process.platform === "darwin")) {
        app.setLoginItemSettings({
          openAtLogin: next.autostartAtBoot,
          args: next.startMinimizedToTray ? ["--minimized"] : [],
        });
      }
      return { ok: true };
    }
  );

  ipcMain.handle(
    "sentinel:notify",
    (_event, payload: { title?: string; body?: string }) => {
      if (!desktopSettings.trayNotificationsEnabled) return;
      if (!Notification.isSupported()) return;
      const title =
        typeof payload?.title === "string" && payload.title.trim()
          ? payload.title.trim().slice(0, 120)
          : "SentinelProc";
      const body =
        typeof payload?.body === "string" ? payload.body.trim().slice(0, 300) : "";
      const notification = new Notification({
        title,
        body,
        icon: getResourcePath("icon.png"),
      });
      notification.on("click", () => showOrFocusWindow());
      notification.show();
    }
  );

  ipcMain.handle("sentinel:minimize-to-tray", () => {
    mainWindow?.hide();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showOrFocusWindow();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId("com.sentinelproc.desktop");

    const rootDir = getAppRootDir();
    const distDir = path.join(rootDir, "dist");
    const envFiles = [
      path.join(app.getPath("userData"), ".env"),
      path.join(rootDir, ".env"),
    ];

    const started = await startServer({
      port: 0,
      host: "127.0.0.1",
      distDir,
      useVite: false,
      envFiles,
    });

    embeddedServer = started.server;
    serverUrl = `http://127.0.0.1:${started.port}`;

    registerIpcHandlers();
    createTray();

    const launchedMinimized = process.argv.includes("--minimized");
    await createMainWindow(launchedMinimized);
  });

  app.on("before-quit", () => {
    isQuitting = true;
    if (embeddedServer) {
      embeddedServer.close();
      embeddedServer = null;
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !desktopSettings.startMinimizedToTray) {
      app.quit();
    }
  });

  app.on("activate", () => {
    showOrFocusWindow();
  });
}
