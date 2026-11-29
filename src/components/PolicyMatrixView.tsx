import React, { useMemo, useState } from "react";
import { Check, Copy, Download, RotateCcw } from "lucide-react";
import { generatePreferencesToml } from "../engine/sentinelEngine";
import {
  ExecutionMode,
  HelpTopic,
  ModePolicySet,
  PolicyAction,
  PolicyConfig,
} from "../types/sentinel";
import { HelpTrigger } from "./HelpTrigger";

interface PolicyMatrixViewProps {
  config: PolicyConfig;
  onUpdatePolicyAction: (
    mode: ExecutionMode,
    category: keyof ModePolicySet,
    action: PolicyAction
  ) => void;
  onToggleAuditOnly: () => void;
  onUpdatePollInterval: (seconds: number) => void;
  onResetDefaults: () => void;
  onAskHelp: (topic: HelpTopic) => void;
}

const MODES: Array<{ id: ExecutionMode; label: string }> = [
  { id: "default", label: "Default" },
  { id: "gaming", label: "Gaming" },
  { id: "coding", label: "Coding" },
  { id: "render", label: "Render" },
];

const CATEGORIES: Array<{ key: keyof ModePolicySet; label: string; hint: string }> = [
  {
    key: "telemetry_bloat",
    label: "Telemetry & Diagnostics",
    hint: "Background crash reporters, analytics, marketing helpers",
  },
  {
    key: "game_launchers",
    label: "Game Launchers",
    hint: "Steam, Epic, Battle.net, Riot background renderer helpers",
  },
  {
    key: "updaters",
    label: "Software Updaters",
    hint: "Adobe, browser, and cloud-drive auto-update daemons",
  },
  {
    key: "hardware_helpers",
    label: "Hardware & RGB Helpers",
    hint: "Motherboard, GPU, and peripheral fan/lighting utilities",
  },
];

const ACTIONS: Array<{ value: PolicyAction; label: string }> = [
  { value: "ignore", label: "ignore" },
  { value: "audit_only", label: "audit_only" },
  { value: "demote_io_cpu", label: "demote_io_cpu" },
  { value: "suspend", label: "suspend" },
  { value: "terminate", label: "terminate" },
];

export const PolicyMatrixView: React.FC<PolicyMatrixViewProps> = ({
  config,
  onUpdatePolicyAction,
  onToggleAuditOnly,
  onUpdatePollInterval,
  onResetDefaults,
  onAskHelp,
}) => {
  const [copied, setCopied] = useState(false);
  const tomlOutput = useMemo(() => generatePreferencesToml(config), [config]);

  const handleCopyToml = async () => {
    try {
      await navigator.clipboard.writeText(tomlOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownloadToml = () => {
    const blob = new Blob([tomlOutput], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "preferences.toml";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Policy Engine & preferences.toml
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure deterministic verdicts per workload profile. Hardcoded OS & SCM Hydra guardrails always apply.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* General Settings Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">Audit-First Mode</span>
              <HelpTrigger
                onAskHelp={onAskHelp}
                topic={{
                  id: "policy-audit-only",
                  kind: "setting",
                  title: "Audit-First Mode",
                  subtitle: `general.audit_only = ${String(config.auditOnly)}`,
                  details: { auditOnly: config.auditOnly },
                  prompt: `Explain how Audit-First Mode (currently ${config.auditOnly ? "enabled" : "disabled"}) interacts with the Policy Matrix rules in ${config.activeMode} mode.`,
                }}
              />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Require explicit approval before suspending or killing
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.auditOnly}
            onClick={onToggleAuditOnly}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              config.auditOnly
                ? "bg-amber-50 text-amber-700 border border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300"
                : "bg-emerald-50 text-emerald-700 border border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300"
            }`}
          >
            {config.auditOnly ? "Enabled" : "Disabled"}
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">Telemetry Poll Interval</span>
              <HelpTrigger
                onAskHelp={onAskHelp}
                topic={{
                  id: "policy-poll-interval",
                  kind: "setting",
                  title: "Telemetry Poll Interval",
                  subtitle: `general.poll_interval_seconds = ${config.pollIntervalSeconds}`,
                  details: { pollIntervalSeconds: config.pollIntervalSeconds },
                  prompt: `Explain the Telemetry Poll Interval setting (currently ${config.pollIntervalSeconds}s). How does changing it affect CPU overhead and false-idleness detection?`,
                }}
              />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              psutil & Win32 scan cadence
            </div>
          </div>
          <select
            aria-label="Poll interval seconds"
            value={config.pollIntervalSeconds}
            onChange={(e) => onUpdatePollInterval(Number(e.target.value))}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            <option value={1}>1s</option>
            <option value={3}>3s</option>
            <option value={5}>5s</option>
            <option value={10}>10s</option>
          </select>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">AI Triage Batch Size</span>
              <HelpTrigger
                onAskHelp={onAskHelp}
                topic={{
                  id: "policy-batch-size",
                  kind: "setting",
                  title: "AI Triage Batch Size",
                  subtitle: `general.auto_triage_batch_size = ${config.autoTriageBatchSize}`,
                  details: { autoTriageBatchSize: config.autoTriageBatchSize },
                  prompt: `Explain the AI Triage Batch Size setting (currently ${config.autoTriageBatchSize} binaries per Gemini request) and how to configure it in Settings.`,
                }}
              />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Max unknown hashes per Gemini call
            </div>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {config.autoTriageBatchSize} binaries
          </span>
        </div>
      </div>

      {/* Policy Matrix Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="px-5 py-3.5 font-medium">Process Category</th>
              {MODES.map((m) => (
                <th key={m.id} className="px-4 py-3.5 font-medium">
                  {m.label} Mode
                  {config.activeMode === m.id && (
                    <span className="ml-2 font-mono text-[11px] text-sky-600 dark:text-sky-400">
                      (Active)
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {CATEGORIES.map((cat) => (
              <tr key={cat.key}>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {cat.label}
                    </span>
                    <HelpTrigger
                      onAskHelp={onAskHelp}
                      topic={{
                        id: `policy-cat-${cat.key}`,
                        kind: "policy",
                        title: `Policy Category: ${cat.label}`,
                        subtitle: `Active (${config.activeMode}): ${config.policies[config.activeMode][cat.key]}`,
                        details: {
                          categoryKey: cat.key,
                          defaultAction: config.policies.default[cat.key],
                          gamingAction: config.policies.gaming[cat.key],
                          codingAction: config.policies.coding[cat.key],
                          renderAction: config.policies.render[cat.key],
                        },
                        prompt: `Explain the "${cat.label}" policy category (${cat.hint}). What kinds of Windows processes or services fall into this category, and what is the difference between ignore, audit_only, demote_io_cpu, suspend, and terminate for it?`,
                      }}
                    />
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{cat.hint}</div>
                </td>
                {MODES.map((m) => (
                  <td key={m.id} className="px-4 py-4">
                    <select
                      aria-label={`${cat.label} policy for ${m.label} mode`}
                      value={config.policies[m.id][cat.key]}
                      onChange={(e) =>
                        onUpdatePolicyAction(
                          m.id,
                          cat.key,
                          e.target.value as PolicyAction
                        )
                      }
                      className="w-full min-w-[140px] rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                    >
                      {ACTIONS.map((act) => (
                        <option key={act.value} value={act.value}>
                          {act.label}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live preferences.toml Preview & Safety Guardrails */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Non-Overridable OS Safety Lists
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <div className="font-medium text-slate-700 dark:text-slate-300">Protected Directories</div>
              <ul className="mt-1.5 space-y-1 font-mono text-slate-600 dark:text-slate-400">
                {config.protectedDirectories.map((dir) => (
                  <li key={dir} className="truncate">
                    {dir}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="font-medium text-slate-700 dark:text-slate-300">Protected Kernel & OS Executables</div>
              <p className="mt-1.5 font-mono leading-relaxed text-slate-600 dark:text-slate-400">
                {config.protectedExecutables.join(", ")}
              </p>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3">
            <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
              preferences.toml
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyToml}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadToml}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="max-h-[340px] overflow-auto bg-slate-50 dark:bg-[#0B1120] p-5 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {tomlOutput}
          </pre>
        </div>
      </div>
    </div>
  );
};
