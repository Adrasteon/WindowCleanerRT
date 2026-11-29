import React, { useState } from "react";
import {
  Check,
  Download,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  X,
} from "lucide-react";
import { generatePreferencesToml } from "../engine/sentinelEngine";
import {
  ExecutionMode,
  HelpTopic,
  PolicyConfig,
  ThemePreference,
} from "../types/sentinel";
import { HelpTrigger } from "./HelpTrigger";

interface SettingsViewProps {
  config: PolicyConfig;
  onUpdateConfig: (updater: (prev: PolicyConfig) => PolicyConfig) => void;
  onSaveSettings: () => void;
  onResetDefaults: () => void;
  onAskHelp: (topic: HelpTopic) => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  helpTopic: HelpTopic;
  onAskHelp: (topic: HelpTopic) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
  helpTopic,
  onAskHelp,
}) => (
  <div className="flex items-center justify-between gap-4 py-3.5">
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {label}
        </span>
        <HelpTrigger topic={helpTopic} onAskHelp={onAskHelp} />
      </div>
      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        {description}
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
        checked
          ? "border-sky-600 bg-sky-600"
          : "border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  config,
  onUpdateConfig,
  onSaveSettings,
  onResetDefaults,
  onAskHelp,
}) => {
  const [newProtectedDir, setNewProtectedDir] = useState("");
  const [newProtectedExe, setNewProtectedExe] = useState("");
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleSaveClick = () => {
    onSaveSettings();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleDownloadToml = () => {
    const toml = generatePreferencesToml(config);
    const blob = new Blob([toml], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "preferences.toml";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddDir = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newProtectedDir.trim();
    if (!cleaned) return;
    if (!config.protectedDirectories.includes(cleaned)) {
      onUpdateConfig((prev) => ({
        ...prev,
        protectedDirectories: [...prev.protectedDirectories, cleaned],
      }));
    }
    setNewProtectedDir("");
  };

  const handleRemoveDir = (dir: string) => {
    onUpdateConfig((prev) => ({
      ...prev,
      protectedDirectories: prev.protectedDirectories.filter((d) => d !== dir),
    }));
  };

  const handleAddExe = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newProtectedExe.trim();
    if (!cleaned) return;
    if (!config.protectedExecutables.some((ex) => ex.toLowerCase() === cleaned.toLowerCase())) {
      onUpdateConfig((prev) => ({
        ...prev,
        protectedExecutables: [...prev.protectedExecutables, cleaned],
      }));
    }
    setNewProtectedExe("");
  };

  const handleRemoveExe = (exe: string) => {
    onUpdateConfig((prev) => ({
      ...prev,
      protectedExecutables: prev.protectedExecutables.filter((e) => e !== exe),
    }));
  };

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: "light", label: "Light", Icon: Sun },
    { id: "dark", label: "Dark", Icon: Moon },
    { id: "system", label: "System", Icon: Monitor },
  ];

  const makeSettingTopic = (
    id: string,
    title: string,
    tomlKey: string,
    currentValue: unknown,
    extraNote?: string
  ): HelpTopic => ({
    id: `setting-${id}`,
    kind: "setting",
    title,
    subtitle: `${tomlKey} = ${JSON.stringify(currentValue)}`,
    details: {
      tomlKey,
      currentValue,
      ...(extraNote ? { note: extraNote } : {}),
    },
    prompt: `Explain the SentinelProc "${title}" setting (${tomlKey}, currently set to ${JSON.stringify(currentValue)}). What does it control, what are the practical trade-offs, and what value do you recommend?`,
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Application Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure telemetry polling cadence, idle resource targets, appearance, and Windows startup behavior. Click any ? icon to ask the advisor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadToml}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export TOML</span>
          </button>

          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {savedFeedback ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save Settings</span>
            )}
          </button>
        </div>
      </div>

      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Appearance & Theme */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Appearance & Theme
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Choose an explicit color scheme or follow your operating system preference.
              </p>
            </div>
            <HelpTrigger
              onAskHelp={onAskHelp}
              topic={makeSettingTopic(
                "theme",
                "Appearance & Theme",
                "system.theme",
                config.theme
              )}
            />
          </div>

          <div
            role="group"
            aria-label="Color theme"
            className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0B1120] p-1"
          >
            {themeOptions.map(({ id, label, Icon }) => {
              const active = config.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, theme: id }))
                  }
                  className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            <ToggleRow
              label="Desktop Tray Notifications"
              description="Display system tray alerts when new background binaries are queued for audit."
              checked={config.trayNotificationsEnabled}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  trayNotificationsEnabled: !prev.trayNotificationsEnabled,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "tray-notifications",
                "Desktop Tray Notifications",
                "system.tray_notifications_enabled",
                config.trayNotificationsEnabled,
                "Synced with Electron Notification IPC via window.sentinelDesktop.syncSettings in desktop builds."
              )}
            />
          </div>
        </section>

        {/* System Integration & Startup */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              System Integration & Boot
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Control Windows startup registration, UAC privileges, and tray daemon behavior.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <ToggleRow
              label="Autostart at Boot"
              description="Automatically launch SentinelProc when signing into Windows."
              checked={config.autostartAtBoot}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  autostartAtBoot: !prev.autostartAtBoot,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "autostart",
                "Autostart at Boot",
                "system.autostart_at_boot",
                config.autostartAtBoot,
                "In packaged Windows Electron builds, toggles app.setLoginItemSettings({ openAtLogin }) via window.sentinelDesktop."
              )}
            />
            <ToggleRow
              label="Start Minimized to System Tray"
              description="Keep the dashboard hidden on startup and run in the notification tray."
              checked={config.startMinimizedToTray}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  startMinimizedToTray: !prev.startMinimizedToTray,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "start-minimized",
                "Start Minimized to System Tray",
                "system.start_minimized_to_tray",
                config.startMinimizedToTray,
                "Passes --minimized on login autostart and minimizes the Electron window to the Windows System Tray on close."
              )}
            />
            <ToggleRow
              label="Request UAC Elevation on Launch"
              description="Acquire Administrator token for NtSuspendProcess and SCM service inspection."
              checked={config.requireUacElevation}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  requireUacElevation: !prev.requireUacElevation,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "uac-elevation",
                "Request UAC Elevation on Launch",
                "system.require_uac_elevation",
                config.requireUacElevation,
                "Windows installer builds generated via electron-builder.yml set requestedExecutionLevel: requireAdministrator."
              )}
            />
          </div>
        </section>

        {/* Telemetry & Idle Thresholds */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Telemetry & Idle Thresholds
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tune polling frequency and resource thresholds that govern idle detection.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="poll-rate" className="font-medium text-slate-800 dark:text-slate-200">
                    Telemetry Polling Rate
                  </label>
                  <HelpTrigger
                    onAskHelp={onAskHelp}
                    topic={makeSettingTopic(
                      "poll-rate",
                      "Telemetry Polling Rate",
                      "general.poll_interval_seconds",
                      config.pollIntervalSeconds
                    )}
                  />
                </div>
                <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {config.pollIntervalSeconds}s
                </span>
              </div>
              <input
                id="poll-rate"
                type="range"
                min={1}
                max={30}
                step={1}
                value={config.pollIntervalSeconds}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    pollIntervalSeconds: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-sky-600 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Frequency of psutil and Win32 Authenticode/idleness scans (1s–30s).
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="idle-cpu" className="font-medium text-slate-800 dark:text-slate-200">
                    Target CPU % at Idle
                  </label>
                  <HelpTrigger
                    onAskHelp={onAskHelp}
                    topic={makeSettingTopic(
                      "idle-cpu",
                      "Target CPU % at Idle",
                      "thresholds.target_idle_cpu_percent",
                      config.targetIdleCpuPercent
                    )}
                  />
                </div>
                <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {config.targetIdleCpuPercent.toFixed(1)}%
                </span>
              </div>
              <input
                id="idle-cpu"
                type="range"
                min={0.5}
                max={25}
                step={0.5}
                value={config.targetIdleCpuPercent}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    targetIdleCpuPercent: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-sky-600 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Processes exceeding this CPU threshold while backgrounded trigger policy evaluation.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="idle-ram" className="font-medium text-slate-800 dark:text-slate-200">
                    Target RAM % at Idle
                  </label>
                  <HelpTrigger
                    onAskHelp={onAskHelp}
                    topic={makeSettingTopic(
                      "idle-ram",
                      "Target RAM % at Idle",
                      "thresholds.target_idle_ram_percent",
                      config.targetIdleRamPercent
                    )}
                  />
                </div>
                <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {config.targetIdleRamPercent}%
                </span>
              </div>
              <input
                id="idle-ram"
                type="range"
                min={20}
                max={95}
                step={5}
                value={config.targetIdleRamPercent}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    targetIdleRamPercent: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-emerald-600 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                System physical memory ceiling above which idle updaters and helpers are prioritized for suspension.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="io-threshold" className="font-medium text-slate-800 dark:text-slate-200">
                    False-Idleness I/O Delta Threshold
                  </label>
                  <HelpTrigger
                    onAskHelp={onAskHelp}
                    topic={makeSettingTopic(
                      "io-threshold",
                      "False-Idleness I/O Delta Threshold",
                      "thresholds.false_idleness_io_threshold_bytes",
                      config.falseIdlenessIoThresholdBytes
                    )}
                  />
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {config.falseIdlenessIoThresholdBytes.toLocaleString()} B
                </span>
              </div>
              <input
                id="io-threshold"
                type="range"
                min={1024}
                max={65536}
                step={1024}
                value={config.falseIdlenessIoThresholdBytes}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    falseIdlenessIoThresholdBytes: Number(e.target.value),
                  }))
                }
                className="mt-2 w-full accent-sky-600 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Disk/network byte delta per interval above which a process is shielded from suspension.
              </p>
            </div>
          </div>
        </section>

        {/* Policy & AI Triage Settings */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Policy Engine & AI Triage
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Configure default workload profile, Gemini Search Grounding batching, and safety overrides.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="default-workload-mode"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  Default Workload Mode
                </label>
                <HelpTrigger
                  onAskHelp={onAskHelp}
                  topic={makeSettingTopic(
                    "active-mode",
                    "Default Workload Mode",
                    "general.active_mode",
                    config.activeMode
                  )}
                />
              </div>
              <select
                id="default-workload-mode"
                value={config.activeMode}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    activeMode: e.target.value as ExecutionMode,
                  }))
                }
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="default">Default</option>
                <option value="gaming">Gaming</option>
                <option value="coding">Coding</option>
                <option value="render">Render</option>
              </select>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="triage-batch-size"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  AI Triage Batch Size
                </label>
                <HelpTrigger
                  onAskHelp={onAskHelp}
                  topic={makeSettingTopic(
                    "batch-size",
                    "AI Triage Batch Size",
                    "general.auto_triage_batch_size",
                    config.autoTriageBatchSize
                  )}
                />
              </div>
              <select
                id="triage-batch-size"
                value={config.autoTriageBatchSize}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    autoTriageBatchSize: Number(e.target.value),
                  }))
                }
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {[1, 2, 3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "binary" : "binaries"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
            <ToggleRow
              label="Audit-First Mode"
              description="Require manual user approval in the Audit Queue before suspending or terminating."
              checked={config.auditOnly}
              onToggle={() =>
                onUpdateConfig((prev) => ({ ...prev, auditOnly: !prev.auditOnly }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "audit-only",
                "Audit-First Mode",
                "general.audit_only",
                config.auditOnly
              )}
            />
            <ToggleRow
              label="Background AI Triage"
              description="Automatically queue unknown SHA-256 hashes for Gemini Search Grounding classification."
              checked={config.aiTriageEnabled}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  aiTriageEnabled: !prev.aiTriageEnabled,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "ai-triage",
                "Background AI Triage",
                "general.ai_triage_enabled",
                config.aiTriageEnabled
              )}
            />
            <ToggleRow
              label="SCM Hydra Avoidance"
              description="Convert hard kills on Windows Service processes into NtSuspendProcess to stop respawns."
              checked={config.hydraAvoidanceEnabled}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  hydraAvoidanceEnabled: !prev.hydraAvoidanceEnabled,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "hydra-avoidance",
                "SCM Hydra Avoidance",
                "system.hydra_avoidance_enabled",
                config.hydraAvoidanceEnabled
              )}
            />
            <ToggleRow
              label="Resume Suspended Processes on Exit"
              description="Automatically call NtResumeProcess on all frozen PIDs during graceful shutdown."
              checked={config.resumeOnExit}
              onToggle={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  resumeOnExit: !prev.resumeOnExit,
                }))
              }
              onAskHelp={onAskHelp}
              helpTopic={makeSettingTopic(
                "resume-on-exit",
                "Resume Suspended Processes on Exit",
                "system.resume_on_exit",
                config.resumeOnExit
              )}
            />
          </div>
        </section>
      </div>

      {/* Protected Paths & Executables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Protected System Directories
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Executables residing in these directories are excluded from modification.
              </p>
            </div>
            <HelpTrigger
              onAskHelp={onAskHelp}
              topic={makeSettingTopic(
                "protected-directories",
                "Protected System Directories",
                "safety.protected_directories",
                config.protectedDirectories
              )}
            />
          </div>

          <form onSubmit={handleAddDir} className="flex gap-2">
            <input
              type="text"
              value={newProtectedDir}
              onChange={(e) => setNewProtectedDir(e.target.value)}
              placeholder="C:\Program Files\CriticalApp"
              aria-label="Add protected directory"
              className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Path</span>
            </button>
          </form>

          <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]">
            {config.protectedDirectories.map((dir) => (
              <li
                key={dir}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300"
              >
                <span className="truncate">{dir}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveDir(dir)}
                  aria-label={`Remove ${dir}`}
                  className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Protected Executables
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Always ignored by policy scans (core kernel executables remain non-overridable).
              </p>
            </div>
            <HelpTrigger
              onAskHelp={onAskHelp}
              topic={makeSettingTopic(
                "protected-executables",
                "Protected Executables",
                "safety.protected_executables",
                config.protectedExecutables
              )}
            />
          </div>

          <form onSubmit={handleAddExe} className="flex gap-2">
            <input
              type="text"
              value={newProtectedExe}
              onChange={(e) => setNewProtectedExe(e.target.value)}
              placeholder="e.g. Docker Desktop.exe"
              aria-label="Add protected executable"
              className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Binary</span>
            </button>
          </form>

          <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]">
            {config.protectedExecutables.map((exe) => (
              <div
                key={exe}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300"
              >
                <span className="truncate">{exe}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveExe(exe)}
                  aria-label={`Remove ${exe}`}
                  className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
