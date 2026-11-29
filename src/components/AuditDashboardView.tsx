import React from "react";
import {
  Check,
  ExternalLink,
  PauseCircle,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AuditLogEntry,
  ExecutionMode,
  HelpTopic,
  PolicyConfig,
  ProcessProfile,
  ProcessSnapshot,
  TelemetryPoint,
} from "../types/sentinel";
import { HelpTrigger } from "./HelpTrigger";
import { TelemetryCharts } from "./TelemetryCharts";

interface AuditDashboardViewProps {
  config: PolicyConfig;
  processes: ProcessSnapshot[];
  profiles: Record<string, ProcessProfile>;
  audits: AuditLogEntry[];
  telemetryHistory: TelemetryPoint[];
  isDark: boolean;
  onChangeMode: (mode: ExecutionMode) => void;
  onToggleAuditOnly: () => void;
  onRunPolicyScan: () => void;
  onResumeAll: () => void;
  onResumeSingle: (pid: number) => void;
  onApproveAudit: (entry: AuditLogEntry) => void;
  onRejectAudit: (entry: AuditLogEntry) => void;
  onAlwaysSuspendAudit: (entry: AuditLogEntry) => void;
  onAskHelp: (topic: HelpTopic) => void;
}

const MODES: Array<{ id: ExecutionMode; label: string }> = [
  { id: "default", label: "Default" },
  { id: "gaming", label: "Gaming" },
  { id: "coding", label: "Coding" },
  { id: "render", label: "Render" },
];

function getRiskTextClass(risk: string): string {
  switch (risk.toLowerCase()) {
    case "safe":
      return "text-emerald-600 dark:text-emerald-400";
    case "low":
      return "text-lime-600 dark:text-lime-400";
    case "medium":
      return "text-amber-600 dark:text-amber-400";
    case "high":
    case "critical":
      return "text-rose-600 dark:text-rose-400";
    default:
      return "text-slate-500 dark:text-slate-400";
  }
}

export const AuditDashboardView: React.FC<AuditDashboardViewProps> = ({
  config,
  processes,
  profiles,
  audits,
  telemetryHistory,
  isDark,
  onChangeMode,
  onToggleAuditOnly,
  onRunPolicyScan,
  onResumeAll,
  onResumeSingle,
  onApproveAudit,
  onRejectAudit,
  onAlwaysSuspendAudit,
  onAskHelp,
}) => {
  const suspendedProcesses = processes.filter((p) => p.runtimeState === "suspended");
  const pendingAudits = audits.filter((a) => a.userApproved === 0 && a.actionTaken.startsWith("AUDIT"));
  const recentHistory = audits.filter((a) => a.userApproved !== 0 || !a.actionTaken.startsWith("AUDIT"));

  const totalCpuSaved =
    suspendedProcesses.reduce((sum, p) => sum + p.cpuPercent, 0) +
    audits
      .filter((a) => a.actionTaken === "TERMINATE" && a.userApproved === 1)
      .reduce((sum, a) => sum + a.cpuPercentBefore, 0);

  const totalRamManaged =
    suspendedProcesses.reduce((sum, p) => sum + p.memoryMb, 0) +
    audits
      .filter((a) => a.actionTaken === "TERMINATE" && a.userApproved === 1)
      .reduce((sum, a) => sum + a.memoryMbReclaimed, 0);

  return (
    <div className="space-y-8">
      {/* Workspace Control Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Process Audit & Enforcement Console
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Deterministic Win32 policy evaluation paired with out-of-band binary verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Execution mode"
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#111827] p-1"
          >
            {MODES.map((m) => {
              const active = config.activeMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMode(m.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    active
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.auditOnly}
            onClick={onToggleAuditOnly}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              config.auditOnly
                ? "border-amber-500/40 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                : "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
            }`}
          >
            {config.auditOnly ? (
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{config.auditOnly ? "Audit-First Active" : "Auto-Enforce Active"}</span>
          </button>

          <button
            type="button"
            onClick={onRunPolicyScan}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run Policy Scan</span>
          </button>

          <button
            type="button"
            disabled={suspendedProcesses.length === 0}
            onClick={onResumeAll}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Resume All ({suspendedProcesses.length})</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            CPU Overhead Mitigated
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {totalCpuSaved.toFixed(1)} %
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Memory Reclaimed / Managed
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {totalRamManaged.toFixed(1)} MB
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Currently Suspended
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {suspendedProcesses.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending Approvals
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {pendingAudits.length}
          </div>
        </div>
      </div>

      {/* Telemetry Charts */}
      <TelemetryCharts
        history={telemetryHistory}
        isDark={isDark}
        onAskHelp={onAskHelp}
      />

      {/* Pending Audit Approval Queue */}
      <section aria-labelledby="pending-audits-heading" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 id="pending-audits-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Pending Audit Approvals
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {pendingAudits.length} awaiting review
          </span>
        </div>

        {pendingAudits.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-6 py-10 text-center">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              No pending audit recommendations in the current mode.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Switch execution mode or run Gemini Triage on unknown binaries to generate policy recommendations.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            {pendingAudits.map((entry) => {
              const profile = profiles[entry.sha256Hash];
              const category = profile?.category || "unknown";
              const risk = profile?.riskLevel || "unknown";
              const summary = profile?.summary || entry.reason;
              const sources = profile?.sourceUrls || [];

              return (
                <div key={entry.logId} className="p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                        <span className="font-semibold text-slate-900 dark:text-slate-50">
                          {entry.executableName}
                        </span>
                        <HelpTrigger
                          onAskHelp={onAskHelp}
                          topic={{
                            id: `audit-${entry.logId}`,
                            kind: profile?.respawnWatchdogService ? "service" : "process",
                            title: entry.executableName,
                            subtitle: `PID ${entry.pid} · Recommended: ${entry.recommendedAction}`,
                            details: {
                              pid: entry.pid,
                              category,
                              risk,
                              recommendedAction: entry.recommendedAction,
                              watchdogService: profile?.respawnWatchdogService,
                              reason: entry.reason,
                            },
                            prompt: `Explain why "${entry.executableName}" (PID ${entry.pid}, category: ${category}, risk: ${risk}) was flagged for "${entry.recommendedAction}" in ${config.activeMode} mode${profile?.respawnWatchdogService ? ` (watchdog service: ${profile.respawnWatchdogService})` : ""}. Should I Approve, Always Suspend, or Allow List it?`,
                          }}
                        />
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          PID {entry.pid}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-600 dark:text-slate-300">{category}</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className={`text-xs font-medium ${getRiskTextClass(risk)}`}>
                          Risk: {risk}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="font-mono text-xs text-sky-600 dark:text-sky-400">
                          Recommended: {entry.recommendedAction}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                          {entry.sha256Hash.slice(0, 12)}
                        </span>
                      </div>

                      <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {summary}
                      </p>

                      {sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>Grounding references:</span>
                          {sources.slice(0, 3).map((src, idx) => (
                            <a
                              key={src.uri}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300 hover:underline"
                            >
                              <span>[{idx + 1}] {src.title.slice(0, 42)}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 lg:pt-0">
                      <button
                        type="button"
                        onClick={() => onApproveAudit(entry)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAlwaysSuspendAudit(entry)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Always Suspend</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectAudit(entry)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Allow List</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Suspended Processes & Action Log */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <section aria-labelledby="suspended-heading" className="space-y-3">
          <h2 id="suspended-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Suspended Processes
          </h2>
          {suspendedProcesses.length === 0 ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No processes are currently frozen via NtSuspendProcess.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              {suspendedProcesses.map((proc) => (
                <div
                  key={proc.pid}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {proc.name}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      PID {proc.pid} · {proc.memoryMb.toFixed(1)} MB · {proc.cpuPercent.toFixed(1)}% CPU before
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <HelpTrigger
                      onAskHelp={onAskHelp}
                      topic={{
                        id: `suspended-${proc.pid}`,
                        kind: proc.serviceName ? "service" : "process",
                        title: proc.serviceName ? `${proc.name} (${proc.serviceName})` : proc.name,
                        subtitle: `Suspended · PID ${proc.pid}`,
                        details: {
                          pid: proc.pid,
                          serviceName: proc.serviceName,
                          memoryMb: proc.memoryMb,
                          cpuPercent: proc.cpuPercent,
                        },
                        prompt: `Explain why "${proc.name}" (PID ${proc.pid}${proc.serviceName ? `, SCM service: ${proc.serviceName}` : ""}) is currently suspended and whether it is safe to leave frozen or resume.`,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onResumeSingle(proc.pid)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="history-heading" className="space-y-3">
          <h2 id="history-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Audit & Enforcement Log
          </h2>
          {recentHistory.length === 0 ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No completed interventions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              {recentHistory.slice(0, 8).map((item) => (
                <div key={item.logId} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.executableName}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {item.actionTaken} · PID {item.pid}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{item.reason}</span>
                    <span className="font-mono tabular-nums shrink-0">{item.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
