/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { AuditDashboardView } from "./components/AuditDashboardView";
import { BinaryCacheView } from "./components/BinaryCacheView";
import { HelpChatDrawer } from "./components/HelpChatDrawer";
import { LiveProcessesView } from "./components/LiveProcessesView";
import { PolicyMatrixView } from "./components/PolicyMatrixView";
import { ProcessAdvisorView } from "./components/ProcessAdvisorView";
import { SettingsView } from "./components/SettingsView";
import { TopBar, WorkspaceTab } from "./components/TopBar";
import {
  INITIAL_AUDITS,
  INITIAL_POLICY_CONFIG,
  INITIAL_PROCESSES,
  INITIAL_PROFILES,
  INITIAL_TELEMETRY_HISTORY,
} from "./data/initialProcesses";
import {
  evaluatePolicy,
  executeControllerAction,
  normalizeWinPath,
} from "./engine/sentinelEngine";
import type { DesktopRuntimeInfo } from "./types/desktop";
import {
  AuditLogEntry,
  ChatMessage,
  ExecutionMode,
  GroundingSource,
  HelpTopic,
  ModePolicySet,
  PolicyAction,
  PolicyConfig,
  ProcessCategory,
  ProcessProfile,
  ProcessSnapshot,
  RiskLevel,
  TelemetryPoint,
  UserOverride,
} from "./types/sentinel";

interface NoticeBanner {
  type: "info" | "error";
  message: string;
}

function nowTimestamp(): string {
  const d = new Date();
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function nowTimeOnly(): string {
  return new Date().toTimeString().slice(0, 8);
}

function computeTotals(
  procList: ProcessSnapshot[],
  auditList: AuditLogEntry[]
): { cpuReclaimedPct: number; ramReclaimedMb: number } {
  const suspended = procList.filter((p) => p.runtimeState === "suspended");
  const terminatedApproved = auditList.filter(
    (a) => a.actionTaken === "TERMINATE" && a.userApproved === 1
  );
  const cpu =
    suspended.reduce((s, p) => s + p.cpuPercent, 0) +
    terminatedApproved.reduce((s, a) => s + a.cpuPercentBefore, 0);
  const ram =
    suspended.reduce((s, p) => s + p.memoryMb, 0) +
    terminatedApproved.reduce((s, a) => s + a.memoryMbReclaimed, 0);
  return {
    cpuReclaimedPct: Number(cpu.toFixed(1)),
    ramReclaimedMb: Number(ram.toFixed(1)),
  };
}

const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: "advisor-welcome",
    role: "model",
    text: "SentinelProc Advisor is ready. Ask about any running executable, Authenticode status, false-idleness shield, or whether a background process is safe to demote, suspend, or terminate.",
    timestamp: "09:50:00",
  },
];

const CONFIG_STORAGE_KEY = "sentinelproc_config_v1";

function loadStoredConfig(): PolicyConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return INITIAL_POLICY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PolicyConfig>;
    return {
      ...INITIAL_POLICY_CONFIG,
      ...parsed,
      policies: {
        ...INITIAL_POLICY_CONFIG.policies,
        ...(parsed.policies ?? {}),
      },
      protectedDirectories: Array.isArray(parsed.protectedDirectories)
        ? parsed.protectedDirectories
        : INITIAL_POLICY_CONFIG.protectedDirectories,
      protectedExecutables: Array.isArray(parsed.protectedExecutables)
        ? parsed.protectedExecutables
        : INITIAL_POLICY_CONFIG.protectedExecutables,
    };
  } catch {
    return INITIAL_POLICY_CONFIG;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("audits");
  const [config, setConfig] = useState<PolicyConfig>(() => loadStoredConfig());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  );
  const [processes, setProcesses] = useState<ProcessSnapshot[]>(INITIAL_PROCESSES);
  const [profiles, setProfiles] = useState<Record<string, ProcessProfile>>(INITIAL_PROFILES);
  const [audits, setAudits] = useState<AuditLogEntry[]>(INITIAL_AUDITS);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(
    INITIAL_TELEMETRY_HISTORY
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT_MESSAGES);
  const [chatSpeedMode, setChatSpeedMode] = useState<"balanced" | "fast">("balanced");
  const [isChatSending, setIsChatSending] = useState(false);
  const [activeHelpTopic, setActiveHelpTopic] = useState<HelpTopic | null>(null);
  const [isHelpDrawerOpen, setIsHelpDrawerOpen] = useState(false);
  const [isTriaging, setIsTriaging] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const [desktopRuntime, setDesktopRuntime] = useState<DesktopRuntimeInfo>({
    isDesktop: false,
    platform: "web",
    appVersion: "1.0.0",
    isPackaged: false,
  });

  useEffect(() => {
    let cancelled = false;
    if (window.sentinelDesktop) {
      void window.sentinelDesktop
        .getRuntimeInfo()
        .then((info) => {
          if (!cancelled && info) {
            setDesktopRuntime(info);
          }
        })
        .catch(() => {
          // Fallback to web defaults if preload bridge is unavailable
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemPrefersDark(media.matches);
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const isDark =
    config.theme === "dark" ||
    (config.theme === "system" && systemPrefersDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
    if (window.sentinelDesktop) {
      void window.sentinelDesktop.syncSettings({
        autostartAtBoot: config.autostartAtBoot,
        startMinimizedToTray: config.startMinimizedToTray,
        trayNotificationsEnabled: config.trayNotificationsEnabled,
      });
    }
  }, [
    config,
  ]);

  const recordTelemetrySnapshot = useCallback(
    (
      nextProcesses: ProcessSnapshot[],
      nextAudits: AuditLogEntry[],
      event: string,
      mode: ExecutionMode
    ) => {
      const totals = computeTotals(nextProcesses, nextAudits);
      setTelemetryHistory((prev) => [
        ...prev.slice(-31),
        {
          time: nowTimeOnly(),
          cpuReclaimedPct: totals.cpuReclaimedPct,
          ramReclaimedMb: totals.ramReclaimedMb,
          event,
          mode,
        },
      ]);
    },
    []
  );

  const unclassifiedProcesses = useMemo(() => {
    return processes.filter((p) => {
      if (p.runtimeState === "terminated") return false;
      const prof = profiles[p.sha256Hash];
      return !prof || prof.category === "unknown";
    });
  }, [processes, profiles]);

  const runPolicyScan = useCallback(
    (
      nextConfig: PolicyConfig = config,
      nextProfiles: Record<string, ProcessProfile> = profiles,
      nextProcesses: ProcessSnapshot[] = processes
    ) => {
      const generatedAudits: AuditLogEntry[] = [];
      const updatedProcesses = nextProcesses.map((proc) => {
        if (proc.runtimeState === "terminated") return proc;
        const prof = nextProfiles[proc.sha256Hash];
        const decision = evaluatePolicy(proc, prof, nextConfig);

        if (decision.verdict === "IGNORE") {
          return proc;
        }

        if (decision.verdict === "AUDIT_ONLY") {
          const actionTag = `AUDIT_${decision.recommendedVerdict}`;
          const alreadyPending = audits.some(
            (a) =>
              a.pid === proc.pid &&
              a.sha256Hash === proc.sha256Hash &&
              a.actionTaken === actionTag &&
              a.userApproved === 0
          );
          if (!alreadyPending) {
            generatedAudits.push({
              logId: `audit-${Date.now()}-${proc.pid}`,
              timestamp: nowTimestamp(),
              pid: proc.pid,
              executableName: proc.name,
              sha256Hash: proc.sha256Hash,
              actionTaken: actionTag,
              recommendedAction: decision.recommendedVerdict,
              cpuPercentBefore: proc.cpuPercent,
              memoryMbReclaimed: proc.memoryMb,
              executionMode: nextConfig.activeMode,
              userApproved: 0,
              reason: decision.reason,
            });
          }
          return proc;
        }

        if (decision.verdict === "SUSPEND" && proc.runtimeState !== "suspended") {
          const res = executeControllerAction("SUSPEND", proc, nextConfig);
          if (res.success) {
            generatedAudits.push({
              logId: `act-${Date.now()}-${proc.pid}`,
              timestamp: nowTimestamp(),
              pid: proc.pid,
              executableName: proc.name,
              sha256Hash: proc.sha256Hash,
              actionTaken: "SUSPEND",
              recommendedAction: "SUSPEND",
              cpuPercentBefore: proc.cpuPercent,
              memoryMbReclaimed: proc.memoryMb,
              executionMode: nextConfig.activeMode,
              userApproved: 1,
              reason: res.message,
            });
            return { ...proc, runtimeState: "suspended" as const };
          }
        }

        if (decision.verdict === "DEMOTE_IO_CPU" && proc.runtimeState === "running") {
          const res = executeControllerAction("DEMOTE", proc, nextConfig);
          if (res.success) {
            generatedAudits.push({
              logId: `act-${Date.now()}-${proc.pid}`,
              timestamp: nowTimestamp(),
              pid: proc.pid,
              executableName: proc.name,
              sha256Hash: proc.sha256Hash,
              actionTaken: "DEMOTE",
              recommendedAction: "DEMOTE_IO_CPU",
              cpuPercentBefore: proc.cpuPercent,
              memoryMbReclaimed: 0,
              executionMode: nextConfig.activeMode,
              userApproved: 1,
              reason: res.message,
            });
            return { ...proc, runtimeState: "demoted" as const };
          }
        }

        if (decision.verdict === "TERMINATE") {
          const res = executeControllerAction("TERMINATE", proc, nextConfig);
          if (res.success) {
            const nextState =
              res.action === "SUSPEND"
                ? ("suspended" as const)
                : ("terminated" as const);
            generatedAudits.push({
              logId: `act-${Date.now()}-${proc.pid}`,
              timestamp: nowTimestamp(),
              pid: proc.pid,
              executableName: proc.name,
              sha256Hash: proc.sha256Hash,
              actionTaken: res.action,
              recommendedAction: decision.recommendedVerdict,
              cpuPercentBefore: proc.cpuPercent,
              memoryMbReclaimed: proc.memoryMb,
              executionMode: nextConfig.activeMode,
              userApproved: 1,
              reason: res.message,
            });
            return { ...proc, runtimeState: nextState };
          }
        }

        return proc;
      });

      const nextAudits =
        generatedAudits.length > 0 ? [...generatedAudits, ...audits] : audits;
      setProcesses(updatedProcesses);
      if (generatedAudits.length > 0) {
        setAudits(nextAudits);
        setNotice({
          type: "info",
          message: `Policy scan evaluated ${updatedProcesses.length} active processes and queued ${generatedAudits.length} new audit/enforcement item(s).`,
        });
      } else {
        setNotice({
          type: "info",
          message: "Policy scan completed with no new audit recommendations.",
        });
      }
      recordTelemetrySnapshot(
        updatedProcesses,
        nextAudits,
        `Policy scan (${nextConfig.activeMode} mode)`,
        nextConfig.activeMode
      );
    },
    [audits, config, processes, profiles, recordTelemetrySnapshot]
  );

  const runGeminiTriage = useCallback(
    async (targets: ProcessSnapshot[]) => {
      if (targets.length === 0 || isTriaging) return;
      setIsTriaging(true);
      setNotice(null);

      try {
        const batch = targets.slice(0, config.autoTriageBatchSize);
        const response = await fetch("/api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            processes: batch.map((p) => ({
              sha256_hash: p.sha256Hash,
              executable_name: p.name,
              exe_path: p.exePath,
              cmdline: p.cmdline,
              parent_process: p.parentProcess,
              publisher_name: p.publisherName,
              is_authenticode_signed: p.isSigned,
            })),
          }),
        });

        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.error || `Triage request failed (${response.status})`);
        }

        const verdicts = Array.isArray(payload?.verdicts) ? payload.verdicts : [];
        const groundingSources: GroundingSource[] = Array.isArray(
          payload?.groundingSources
        )
          ? payload.groundingSources
          : [];

        if (verdicts.length === 0) {
          throw new Error("Gemini returned zero process verdicts for this batch.");
        }

        const nextProfiles = { ...profiles };
        const byHash = new Map(batch.map((b) => [b.sha256Hash, b]));

        for (const v of verdicts) {
          const hash = String(v.sha256_hash || "");
          const src = byHash.get(hash) ?? batch.find((b) => b.name.toLowerCase() === String(v.executable_name || "").toLowerCase());
          if (!src) continue;

          const existing = nextProfiles[src.sha256Hash];
          nextProfiles[src.sha256Hash] = {
            sha256Hash: src.sha256Hash,
            executableName: String(v.executable_name || src.name),
            normalizedPath: src.normalizedPath,
            publisherName: String(v.vendor_publisher || src.publisherName || ""),
            isAuthenticodeSigned: src.isSigned,
            category: (v.category || "unknown") as ProcessCategory,
            riskLevel: (v.risk_level || "unknown") as RiskLevel,
            safeToSuspend: Boolean(v.safe_to_suspend),
            safeToKill: Boolean(v.safe_to_kill),
            respawnWatchdogService: v.respawn_watchdog_service
              ? String(v.respawn_watchdog_service)
              : null,
            summary: String(v.summary || ""),
            sourceUrls: groundingSources,
            userOverride: existing?.userOverride ?? "none",
            updatedAt: nowTimestamp(),
          };
        }

        setProfiles(nextProfiles);
        runPolicyScan(config, nextProfiles, processes);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to run Gemini Search Grounding triage.";
        setNotice({ type: "error", message });
      } finally {
        setIsTriaging(false);
      }
    },
    [config, isTriaging, processes, profiles, runPolicyScan]
  );

  const handleAddAndTriageCustom = async (custom: {
    name: string;
    exePath: string;
    cmdline: string;
    parentProcess: string;
    sha256Hash: string;
  }) => {
    const newPid = Math.floor(17000 + Math.random() * 8000);
    const snapshot: ProcessSnapshot = {
      pid: newPid,
      name: custom.name,
      exePath: custom.exePath || `C:\\Program Files\\Unknown\\${custom.name}`,
      normalizedPath: normalizeWinPath(
        custom.exePath || `C:\\Program Files\\Unknown\\${custom.name}`
      ),
      cmdline: custom.cmdline ? custom.cmdline.split(/\s+/) : [custom.name],
      parentProcess: custom.parentProcess || "explorer.exe",
      ppid: 3420,
      cpuPercent: 2.1,
      memoryMb: 74.0,
      ioBytesDelta: 320,
      sha256Hash: custom.sha256Hash,
      isSigned: false,
      isMicrosoftSigned: false,
      signatureMethod: "unsigned",
      publisherName: "",
      isFalseIdle: false,
      falseIdleReasons: [],
      serviceName: null,
      runtimeState: "running",
    };

    const nextProcesses = [snapshot, ...processes];
    setProcesses(nextProcesses);
    await runGeminiTriage([snapshot]);
  };

  const handleExecuteAction = (
    action: "SUSPEND" | "RESUME" | "DEMOTE" | "TERMINATE",
    snapshot: ProcessSnapshot
  ) => {
    const res = executeControllerAction(action, snapshot, config);

    if (!res.success) {
      setNotice({ type: "error", message: res.message });
      return;
    }

    const nextProcesses = processes.map((p) => {
      if (p.pid !== snapshot.pid) return p;
      if (res.action === "RESUME") return { ...p, runtimeState: "running" as const };
      if (res.action === "SUSPEND") return { ...p, runtimeState: "suspended" as const };
      if (res.action === "DEMOTE") return { ...p, runtimeState: "demoted" as const };
      if (res.action === "TERMINATE") return { ...p, runtimeState: "terminated" as const };
      return p;
    });

    const newAudit: AuditLogEntry = {
      logId: `ctrl-${Date.now()}-${snapshot.pid}`,
      timestamp: nowTimestamp(),
      pid: snapshot.pid,
      executableName: snapshot.name,
      sha256Hash: snapshot.sha256Hash,
      actionTaken: res.action,
      recommendedAction:
        res.action === "DEMOTE"
          ? "DEMOTE_IO_CPU"
          : res.action === "TERMINATE"
          ? "TERMINATE"
          : res.action === "SUSPEND"
          ? "SUSPEND"
          : "IGNORE",
      cpuPercentBefore: snapshot.cpuPercent,
      memoryMbReclaimed:
        res.action === "DEMOTE" || res.action === "RESUME" ? 0 : snapshot.memoryMb,
      executionMode: config.activeMode,
      userApproved: 1,
      reason: res.message,
    };
    const nextAudits = [newAudit, ...audits];

    setProcesses(nextProcesses);
    setAudits(nextAudits);
    recordTelemetrySnapshot(
      nextProcesses,
      nextAudits,
      `${res.action} ${snapshot.name} (PID ${snapshot.pid})`,
      config.activeMode
    );

    setNotice({ type: "info", message: res.message });
  };

  const handleApproveAudit = (entry: AuditLogEntry) => {
    const proc = processes.find((p) => p.pid === entry.pid);
    if (!proc) return;

    const actionType: "SUSPEND" | "DEMOTE" | "TERMINATE" =
      entry.recommendedAction === "TERMINATE"
        ? "TERMINATE"
        : entry.recommendedAction === "DEMOTE_IO_CPU"
        ? "DEMOTE"
        : "SUSPEND";

    const res = executeControllerAction(actionType, proc, config);
    if (!res.success) {
      setNotice({ type: "error", message: res.message });
      return;
    }

    const nextAudits = audits.map((a) =>
      a.logId === entry.logId
        ? {
            ...a,
            userApproved: 1 as const,
            actionTaken: res.action,
            reason: res.message,
          }
        : a
    );

    const nextProcesses = processes.map((p) => {
      if (p.pid !== proc.pid) return p;
      if (res.action === "SUSPEND") return { ...p, runtimeState: "suspended" as const };
      if (res.action === "DEMOTE") return { ...p, runtimeState: "demoted" as const };
      if (res.action === "TERMINATE") return { ...p, runtimeState: "terminated" as const };
      return p;
    });

    setAudits(nextAudits);
    setProcesses(nextProcesses);
    recordTelemetrySnapshot(
      nextProcesses,
      nextAudits,
      `Approved ${res.action} for ${entry.executableName}`,
      config.activeMode
    );

    setNotice({ type: "info", message: res.message });
  };

  const handleRejectAudit = (entry: AuditLogEntry) => {
    setAudits((prev) =>
      prev.map((a) =>
        a.logId === entry.logId
          ? { ...a, userApproved: -1, reason: "Rejected by user · added to allow list" }
          : a
      )
    );
    setProfiles((prev) => {
      const existing = prev[entry.sha256Hash];
      if (!existing) return prev;
      return {
        ...prev,
        [entry.sha256Hash]: {
          ...existing,
          userOverride: "always_allow",
          updatedAt: nowTimestamp(),
        },
      };
    });
    setNotice({
      type: "info",
      message: `${entry.executableName} added to persistent allow list (always_allow).`,
    });
  };

  const handleAlwaysSuspendAudit = (entry: AuditLogEntry) => {
    const proc = processes.find((p) => p.pid === entry.pid);
    let nextProcesses = processes;
    if (proc) {
      const res = executeControllerAction("SUSPEND", proc, config);
      if (!res.success) {
        setNotice({ type: "error", message: res.message });
        return;
      }
      nextProcesses = processes.map((p) =>
        p.pid === proc.pid ? { ...p, runtimeState: "suspended" as const } : p
      );
      setProcesses(nextProcesses);
    }

    setProfiles((prev) => {
      const existing = prev[entry.sha256Hash];
      if (!existing) return prev;
      return {
        ...prev,
        [entry.sha256Hash]: {
          ...existing,
          userOverride: "always_suspend",
          updatedAt: nowTimestamp(),
        },
      };
    });

    const nextAudits = audits.map((a) =>
      a.logId === entry.logId
        ? {
            ...a,
            userApproved: 1 as const,
            actionTaken: "SUSPEND",
            reason: "User set override always_suspend",
          }
        : a
    );
    setAudits(nextAudits);
    recordTelemetrySnapshot(
      nextProcesses,
      nextAudits,
      `Always suspend ${entry.executableName}`,
      config.activeMode
    );
  };

  const handleResumeAll = () => {
    let count = 0;
    const nextProcesses = processes.map((p) => {
      if (p.runtimeState === "suspended") {
        count += 1;
        return { ...p, runtimeState: "running" as const };
      }
      return p;
    });
    setProcesses(nextProcesses);
    recordTelemetrySnapshot(
      nextProcesses,
      audits,
      `Resumed ${count} suspended process(es)`,
      config.activeMode
    );
    setNotice({
      type: "info",
      message: `NtResumeProcess restored ${count} suspended process(es).`,
    });
  };

  const handleResumeSingle = (pid: number) => {
    const proc = processes.find((p) => p.pid === pid);
    if (!proc) return;
    handleExecuteAction("RESUME", proc);
  };

  const handleChangeMode = (mode: ExecutionMode) => {
    const nextConfig = { ...config, activeMode: mode };
    setConfig(nextConfig);
    runPolicyScan(nextConfig, profiles, processes);
  };

  const handleToggleAuditOnly = () => {
    const nextConfig = { ...config, auditOnly: !config.auditOnly };
    setConfig(nextConfig);
    setNotice({
      type: "info",
      message: `Audit-First Mode ${nextConfig.auditOnly ? "enabled" : "disabled"}.`,
    });
  };

  const handleChangeOverride = (sha256Hash: string, override: UserOverride) => {
    const nextProfiles = {
      ...profiles,
      [sha256Hash]: {
        ...profiles[sha256Hash],
        userOverride: override,
        updatedAt: nowTimestamp(),
      },
    };
    setProfiles(nextProfiles);
    setNotice({
      type: "info",
      message: `Updated override for ${nextProfiles[sha256Hash].executableName} to ${override}.`,
    });
  };

  const handleUpdatePolicyAction = (
    mode: ExecutionMode,
    category: keyof ModePolicySet,
    action: PolicyAction
  ) => {
    setConfig((prev) => ({
      ...prev,
      policies: {
        ...prev.policies,
        [mode]: {
          ...prev.policies[mode],
          [category]: action,
        },
      },
    }));
  };

  const handleSendChatMessage = useCallback(
    async (text: string, helpTopic?: HelpTopic | null) => {
      const trimmed = text.trim();
      if (!trimmed || isChatSending) return;

      const userMsg: ChatMessage = {
        id: `usr-${Date.now()}`,
        role: "user",
        text: trimmed,
        timestamp: nowTimeOnly(),
      };

      const nextHistory = [...chatMessages, userMsg];
      setChatMessages(nextHistory);
      setIsChatSending(true);
      setNotice(null);

      try {
        const telemetryContext = {
          activeMode: config.activeMode,
          auditOnly: config.auditOnly,
          desktopRuntime,
          settings: {
            pollIntervalSeconds: config.pollIntervalSeconds,
            aiTriageEnabled: config.aiTriageEnabled,
            autoTriageBatchSize: config.autoTriageBatchSize,
            targetIdleCpuPercent: config.targetIdleCpuPercent,
            targetIdleRamPercent: config.targetIdleRamPercent,
            falseIdlenessIoThresholdBytes: config.falseIdlenessIoThresholdBytes,
            hydraAvoidanceEnabled: config.hydraAvoidanceEnabled,
            resumeOnExit: config.resumeOnExit,
            theme: config.theme,
            autostartAtBoot: config.autostartAtBoot,
            startMinimizedToTray: config.startMinimizedToTray,
            requireUacElevation: config.requireUacElevation,
            trayNotificationsEnabled: config.trayNotificationsEnabled,
            protectedDirectories: config.protectedDirectories,
            protectedExecutables: config.protectedExecutables,
          },
          ...(helpTopic
            ? {
                focusedHelpItem: {
                  kind: helpTopic.kind,
                  title: helpTopic.title,
                  subtitle: helpTopic.subtitle,
                  details: helpTopic.details,
                },
              }
            : {}),
          processes: processes
            .filter((p) => p.runtimeState !== "terminated")
            .map((p) => {
              const prof = profiles[p.sha256Hash];
              const decision = evaluatePolicy(p, prof, config);
              return {
                pid: p.pid,
                name: p.name,
                exePath: p.exePath,
                category: prof?.category ?? "unknown",
                riskLevel: prof?.riskLevel ?? "unknown",
                isSigned: p.isSigned,
                signatureMethod: p.signatureMethod,
                serviceName: p.serviceName,
                isFalseIdle: p.isFalseIdle,
                falseIdleReasons: p.falseIdleReasons,
                cpuPercent: p.cpuPercent,
                memoryMb: p.memoryMb,
                runtimeState: p.runtimeState,
                verdict: decision.verdict,
              };
            }),
        };

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextHistory
              .filter((m) => m.id !== "advisor-welcome")
              .map((m) => ({ role: m.role, text: m.text })),
            context: telemetryContext,
            speedMode: chatSpeedMode,
          }),
        });

        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.error || `Advisor request failed (${response.status})`);
        }

        const replyMsg: ChatMessage = {
          id: `mdl-${Date.now()}`,
          role: "model",
          text: String(payload?.reply || "No response text returned."),
          timestamp: nowTimeOnly(),
          groundingSources: Array.isArray(payload?.groundingSources)
            ? payload.groundingSources
            : [],
          modelUsed: payload?.model ? String(payload.model) : undefined,
        };
        setChatMessages((prev) => [...prev, replyMsg]);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to reach SentinelProc Gemini Advisor.";
        setNotice({ type: "error", message });
      } finally {
        setIsChatSending(false);
      }
    },
    [chatMessages, chatSpeedMode, config, desktopRuntime, isChatSending, processes, profiles]
  );

  const handleResetChatThread = () => {
    setChatMessages([
      {
        ...INITIAL_CHAT_MESSAGES[0],
        id: `advisor-welcome-${Date.now()}`,
        timestamp: nowTimeOnly(),
      },
    ]);
  };

  const handleAskHelp = useCallback(
    (topic: HelpTopic) => {
      setActiveHelpTopic(topic);
      setIsHelpDrawerOpen(true);
      void handleSendChatMessage(topic.prompt, topic);
    },
    [handleSendChatMessage]
  );

  const handleAskAdvisorAboutProcess = (proc: ProcessSnapshot) => {
    const prof = profiles[proc.sha256Hash];
    const statusDesc =
      prof && prof.category !== "unknown"
        ? `classified as ${prof.category}`
        : "unclassified";
    setIsHelpDrawerOpen(false);
    setActiveTab("advisor");
    void handleSendChatMessage(
      `Identify ${proc.name} (PID ${proc.pid}, path: ${proc.exePath}, ${statusDesc}) and recommend whether I should ignore, demote, suspend, or terminate it under ${config.activeMode} mode.`
    );
  };

  const handleSaveSettings = () => {
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
      setNotice({
        type: "info",
        message: "Settings saved and synchronized with preferences.toml schema.",
      });
    } catch {
      setNotice({
        type: "error",
        message: "Unable to persist settings to browser local storage.",
      });
    }
  };

  const handleResetSettings = () => {
    setConfig(INITIAL_POLICY_CONFIG);
    try {
      window.localStorage.setItem(
        CONFIG_STORAGE_KEY,
        JSON.stringify(INITIAL_POLICY_CONFIG)
      );
    } catch {
      // Ignore storage errors
    }
    setNotice({
      type: "info",
      message: "All settings restored to default preferences.toml values.",
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 transition-colors">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        unclassifiedCount={unclassifiedProcesses.length}
        isTriaging={isTriaging}
        onTriageUnknowns={() => runGeminiTriage(unclassifiedProcesses)}
      />

      <main className="mx-auto max-w-[1440px] px-6 py-8">
        {notice && (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            className={`mb-6 flex items-start justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
              notice.type === "error"
                ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
                : "border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {notice.type === "error" ? (
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                  aria-hidden="true"
                />
              )}
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === "audits" && (
          <AuditDashboardView
            config={config}
            processes={processes}
            profiles={profiles}
            audits={audits}
            telemetryHistory={telemetryHistory}
            isDark={isDark}
            onChangeMode={handleChangeMode}
            onToggleAuditOnly={handleToggleAuditOnly}
            onRunPolicyScan={() => runPolicyScan()}
            onResumeAll={handleResumeAll}
            onResumeSingle={handleResumeSingle}
            onApproveAudit={handleApproveAudit}
            onRejectAudit={handleRejectAudit}
            onAlwaysSuspendAudit={handleAlwaysSuspendAudit}
            onAskHelp={handleAskHelp}
          />
        )}

        {activeTab === "processes" && (
          <LiveProcessesView
            processes={processes}
            profiles={profiles}
            config={config}
            isTriaging={isTriaging}
            onTriageProcesses={runGeminiTriage}
            onAddAndTriageCustom={handleAddAndTriageCustom}
            onExecuteAction={handleExecuteAction}
            onAskAdvisor={handleAskAdvisorAboutProcess}
            onAskHelp={handleAskHelp}
          />
        )}

        {activeTab === "cache" && (
          <BinaryCacheView
            profiles={profiles}
            onChangeOverride={handleChangeOverride}
            onAskHelp={handleAskHelp}
          />
        )}

        {activeTab === "policy" && (
          <PolicyMatrixView
            config={config}
            onUpdatePolicyAction={handleUpdatePolicyAction}
            onToggleAuditOnly={handleToggleAuditOnly}
            onUpdatePollInterval={(seconds) =>
              setConfig((prev) => ({ ...prev, pollIntervalSeconds: seconds }))
            }
            onResetDefaults={handleResetSettings}
            onAskHelp={handleAskHelp}
          />
        )}

        {activeTab === "advisor" && (
          <ProcessAdvisorView
            messages={chatMessages}
            isSending={isChatSending}
            speedMode={chatSpeedMode}
            onChangeSpeedMode={setChatSpeedMode}
            onSendMessage={handleSendChatMessage}
            onResetThread={handleResetChatThread}
            processes={processes}
            profiles={profiles}
            config={config}
            onExecuteAction={handleExecuteAction}
          />
        )}

        {activeTab === "settings" && (
          <SettingsView
            config={config}
            onUpdateConfig={setConfig}
            onSaveSettings={handleSaveSettings}
            onResetDefaults={handleResetSettings}
            onAskHelp={handleAskHelp}
          />
        )}
      </main>

      <HelpChatDrawer
        isOpen={isHelpDrawerOpen}
        topic={activeHelpTopic}
        messages={chatMessages}
        isSending={isChatSending}
        speedMode={chatSpeedMode}
        onChangeSpeedMode={setChatSpeedMode}
        onSendMessage={handleSendChatMessage}
        onResetThread={handleResetChatThread}
        onOpenFullAdvisor={() => {
          setIsHelpDrawerOpen(false);
          setActiveTab("advisor");
        }}
        onClose={() => setIsHelpDrawerOpen(false)}
      />
    </div>
  );
}
