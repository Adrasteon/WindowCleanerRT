import {
  ActionResult,
  ExecutionMode,
  PolicyAction,
  PolicyConfig,
  PolicyDecision,
  PolicyVerdict,
  ProcessProfile,
  ProcessSnapshot,
} from "../types/sentinel";

export const HARDCODED_PROTECTED_EXECUTABLES = new Set<string>([
  "system",
  "idle",
  "system idle process",
  "registry",
  "secure system",
  "memory compression",
  "smss.exe",
  "csrss.exe",
  "wininit.exe",
  "winlogon.exe",
  "services.exe",
  "lsass.exe",
  "lsm.exe",
  "svchost.exe",
  "dwm.exe",
  "fontdrvhost.exe",
  "wmiprvse.exe",
  "sihost.exe",
  "taskhostw.exe",
  "explorer.exe",
  "ctfmon.exe",
  "msmpeng.exe",
  "nissrv.exe",
  "securityhealthservice.exe",
  "securityhealthsystray.exe",
  "smartscreen.exe",
  "sentinelproc.exe",
]);

export const HARDCODED_PROTECTED_ROOTS = [
  "c:\\windows\\system32",
  "c:\\windows\\syswow64",
  "c:\\windows\\winsxs",
  "c:\\program files\\windows defender",
  "c:\\program files\\windows security",
];

export function normalizeWinPath(exePath: string): string {
  return exePath.trim().replace(/\//g, "\\").toLowerCase();
}

export function checkSafetyProtection(
  snapshot: ProcessSnapshot,
  config: PolicyConfig
): string | null {
  if (snapshot.pid === 0 || snapshot.pid === 4) {
    return `Protected kernel PID (${snapshot.pid})`;
  }

  const lowerName = snapshot.name.toLowerCase();
  const configuredProtectedExes = new Set(
    config.protectedExecutables.map((e) => e.toLowerCase())
  );

  if (HARDCODED_PROTECTED_EXECUTABLES.has(lowerName) || configuredProtectedExes.has(lowerName)) {
    return `Hardcoded protected system executable: ${snapshot.name}`;
  }

  const normPath = normalizeWinPath(snapshot.normalizedPath || snapshot.exePath);
  if (normPath) {
    for (const root of HARDCODED_PROTECTED_ROOTS) {
      if ((normPath.startsWith(`${root}\\`) || normPath === root) && snapshot.isMicrosoftSigned) {
        return `Signed Microsoft binary in protected OS path: ${snapshot.exePath}`;
      }
    }

    for (const extraDir of config.protectedDirectories) {
      const normDir = normalizeWinPath(extraDir);
      if (normDir && normPath.startsWith(`${normDir}\\`)) {
        if (snapshot.isMicrosoftSigned || normDir.includes("\\windows\\")) {
          return `Executable resides in protected directory: ${extraDir}`;
        }
      }
    }
  }

  return null;
}

function mapActionString(action: PolicyAction): PolicyVerdict {
  switch (action) {
    case "ignore":
      return "IGNORE";
    case "audit_only":
      return "AUDIT_ONLY";
    case "suspend":
      return "SUSPEND";
    case "demote_io_cpu":
      return "DEMOTE_IO_CPU";
    case "terminate":
      return "TERMINATE";
    default:
      return "IGNORE";
  }
}

function wrapAudit(
  recommended: PolicyVerdict,
  auditFirst: boolean,
  reason: string,
  bypassAudit = false
): PolicyDecision {
  if (recommended === "IGNORE") {
    return { verdict: "IGNORE", recommendedVerdict: "IGNORE", reason, auditWrapped: false };
  }
  if (recommended === "AUDIT_ONLY") {
    return {
      verdict: "AUDIT_ONLY",
      recommendedVerdict: "SUSPEND",
      reason,
      auditWrapped: true,
    };
  }
  if (auditFirst && !bypassAudit) {
    return {
      verdict: "AUDIT_ONLY",
      recommendedVerdict: recommended,
      reason: `audit_first(${recommended}) | ${reason}`,
      auditWrapped: true,
    };
  }
  return {
    verdict: recommended,
    recommendedVerdict: recommended,
    reason,
    auditWrapped: false,
  };
}

export function evaluatePolicy(
  snapshot: ProcessSnapshot,
  profile: ProcessProfile | undefined,
  config: PolicyConfig
): PolicyDecision {
  // 1. Hardcoded OS safety bypass
  const protectionReason = checkSafetyProtection(snapshot, config);
  if (protectionReason) {
    return {
      verdict: "IGNORE",
      recommendedVerdict: "IGNORE",
      reason: protectionReason,
      auditWrapped: false,
    };
  }

  // 2. Unknown binary awaiting AI classification
  if (!profile || profile.category === "unknown") {
    return {
      verdict: "IGNORE",
      recommendedVerdict: "IGNORE",
      reason: "unclassified_awaiting_triage",
      auditWrapped: false,
    };
  }

  // 3. User override precedence (stored in SQLite profile)
  if (profile.userOverride === "always_allow") {
    return {
      verdict: "IGNORE",
      recommendedVerdict: "IGNORE",
      reason: "user_override_always_allow",
      auditWrapped: false,
    };
  }

  if (profile.userOverride === "always_suspend") {
    if (snapshot.isFalseIdle) {
      return {
        verdict: "IGNORE",
        recommendedVerdict: "IGNORE",
        reason: `false_idleness_bypass: ${snapshot.falseIdleReasons.join(", ")}`,
        auditWrapped: false,
      };
    }
    return wrapAudit("SUSPEND", config.auditOnly, "user_override_always_suspend", true);
  }

  if (profile.userOverride === "always_kill") {
    if (snapshot.isFalseIdle) {
      return {
        verdict: "IGNORE",
        recommendedVerdict: "IGNORE",
        reason: `false_idleness_bypass: ${snapshot.falseIdleReasons.join(", ")}`,
        auditWrapped: false,
      };
    }
    const target: PolicyVerdict = snapshot.serviceName ? "SUSPEND" : "TERMINATE";
    return wrapAudit(target, config.auditOnly, "user_override_always_kill", true);
  }

  // 4. Core OS or user foreground application protection
  if (profile.category === "core_os" || profile.category === "user_app") {
    return {
      verdict: "IGNORE",
      recommendedVerdict: "IGNORE",
      reason: `protected_category:${profile.category}`,
      auditWrapped: false,
    };
  }

  // 5. False idleness inspection
  if (snapshot.isFalseIdle) {
    return {
      verdict: "IGNORE",
      recommendedVerdict: "IGNORE",
      reason: `false_idleness_detected:${snapshot.falseIdleReasons.join(",")}`,
      auditWrapped: false,
    };
  }

  // 6. Category policy lookup
  const modePolicies = config.policies[config.activeMode] || config.policies.default;
  let rawAction: PolicyAction = "ignore";
  if (profile.category === "telemetry_bloat") rawAction = modePolicies.telemetry_bloat;
  else if (profile.category === "game_launcher") rawAction = modePolicies.game_launchers;
  else if (profile.category === "updater") rawAction = modePolicies.updaters;
  else if (profile.category === "hardware_helper") rawAction = modePolicies.hardware_helpers;
  else if (profile.category === "malware_suspicious") rawAction = "audit_only";

  let verdict = mapActionString(rawAction);

  // 7. Safety & Hydra downgrade rules
  if (verdict === "TERMINATE") {
    if (snapshot.serviceName || profile.respawnWatchdogService || !profile.safeToKill) {
      verdict = profile.safeToSuspend ? "SUSPEND" : "DEMOTE_IO_CPU";
    }
  }

  if (verdict === "SUSPEND" && !profile.safeToSuspend) {
    verdict = "DEMOTE_IO_CPU";
  }

  return wrapAudit(
    verdict,
    config.auditOnly,
    `mode:${config.activeMode} · category:${profile.category}`,
    false
  );
}

export function executeControllerAction(
  requestedAction: "SUSPEND" | "RESUME" | "DEMOTE" | "TERMINATE",
  snapshot: ProcessSnapshot,
  config: PolicyConfig
): ActionResult {
  if (requestedAction === "RESUME") {
    return {
      success: true,
      action: "RESUME",
      pid: snapshot.pid,
      message: `NtResumeProcess resumed ${snapshot.name} (PID ${snapshot.pid}).`,
      blockedBySafety: false,
    };
  }

  const safetyBlock = checkSafetyProtection(snapshot, config);
  if (safetyBlock) {
    return {
      success: false,
      action: requestedAction,
      pid: snapshot.pid,
      message: `SAFETY BLOCK: ${safetyBlock}`,
      blockedBySafety: true,
    };
  }

  if (requestedAction === "TERMINATE" && snapshot.serviceName && config.hydraAvoidanceEnabled) {
    return {
      success: true,
      action: "SUSPEND",
      pid: snapshot.pid,
      message: `HYDRA AVOIDANCE: PID ${snapshot.pid} hosts Windows Service '${snapshot.serviceName}'. Suspended via NtSuspendProcess instead of killing.`,
      blockedBySafety: false,
      hydraConvertedToSuspend: true,
    };
  }

  if (requestedAction === "SUSPEND") {
    return {
      success: true,
      action: "SUSPEND",
      pid: snapshot.pid,
      message: `NtSuspendProcess froze all threads for ${snapshot.name} (PID ${snapshot.pid}).`,
      blockedBySafety: false,
    };
  }

  if (requestedAction === "DEMOTE") {
    return {
      success: true,
      action: "DEMOTE",
      pid: snapshot.pid,
      message: `SetPriorityClass(BELOW_NORMAL) + NtSetInformationProcess(IoPriority=Low) applied to PID ${snapshot.pid}.`,
      blockedBySafety: false,
    };
  }

  return {
    success: true,
    action: "TERMINATE",
    pid: snapshot.pid,
    message: `Terminated ${snapshot.name} (PID ${snapshot.pid}). Reclaimed ${snapshot.memoryMb.toFixed(1)} MB.`,
    blockedBySafety: false,
  };
}

export function generatePreferencesToml(config: PolicyConfig): string {
  const modes: ExecutionMode[] = ["default", "gaming", "coding", "render"];
  const lines: string[] = [
    "[general]",
    `active_mode = "${config.activeMode}"`,
    `audit_only = ${config.auditOnly ? "true" : "false"}`,
    `poll_interval_seconds = ${config.pollIntervalSeconds}`,
    `ai_triage_enabled = ${config.aiTriageEnabled ? "true" : "false"}`,
    `auto_triage_batch_size = ${config.autoTriageBatchSize}`,
    "",
    "[thresholds]",
    `target_idle_cpu_percent = ${config.targetIdleCpuPercent}`,
    `target_idle_ram_percent = ${config.targetIdleRamPercent}`,
    `false_idleness_io_threshold_bytes = ${config.falseIdlenessIoThresholdBytes}`,
    "",
    "[system]",
    `theme = "${config.theme}"`,
    `autostart_at_boot = ${config.autostartAtBoot ? "true" : "false"}`,
    `start_minimized_to_tray = ${config.startMinimizedToTray ? "true" : "false"}`,
    `require_uac_elevation = ${config.requireUacElevation ? "true" : "false"}`,
    `tray_notifications_enabled = ${config.trayNotificationsEnabled ? "true" : "false"}`,
    `hydra_avoidance_enabled = ${config.hydraAvoidanceEnabled ? "true" : "false"}`,
    `resume_on_exit = ${config.resumeOnExit ? "true" : "false"}`,
    "",
    "[safety]",
    "protected_directories = [",
    ...config.protectedDirectories.map((d) => `    "${d.replace(/\\/g, "\\\\")}",`),
    "]",
    "",
    "protected_executables = [",
    ...config.protectedExecutables.map((e) => `    "${e}",`),
    "]",
  ];

  for (const mode of modes) {
    const p = config.policies[mode];
    lines.push(
      "",
      `[policies.${mode}]`,
      `telemetry_bloat = "${p.telemetry_bloat}"`,
      `game_launchers = "${p.game_launchers}"`,
      `updaters = "${p.updaters}"`,
      `hardware_helpers = "${p.hardware_helpers}"`
    );
  }

  return lines.join("\n") + "\n";
}
