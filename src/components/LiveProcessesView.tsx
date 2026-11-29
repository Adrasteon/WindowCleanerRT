import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  checkSafetyProtection,
  evaluatePolicy,
} from "../engine/sentinelEngine";
import {
  HelpTopic,
  PolicyConfig,
  ProcessProfile,
  ProcessSnapshot,
} from "../types/sentinel";
import { HelpTrigger } from "./HelpTrigger";

interface LiveProcessesViewProps {
  processes: ProcessSnapshot[];
  profiles: Record<string, ProcessProfile>;
  config: PolicyConfig;
  isTriaging: boolean;
  onTriageProcesses: (targets: ProcessSnapshot[]) => void;
  onAddAndTriageCustom: (custom: {
    name: string;
    exePath: string;
    cmdline: string;
    parentProcess: string;
    sha256Hash: string;
  }) => Promise<void>;
  onExecuteAction: (
    action: "SUSPEND" | "RESUME" | "DEMOTE" | "TERMINATE",
    snapshot: ProcessSnapshot
  ) => void;
  onAskAdvisor?: (snapshot: ProcessSnapshot) => void;
  onAskHelp: (topic: HelpTopic) => void;
}

type ProcessFilter = "all" | "unknown" | "protected" | "false_idle" | "suspended";

function buildProcessHelpTopic(
  proc: ProcessSnapshot,
  profile: ProcessProfile | undefined,
  verdict: string
): HelpTopic {
  const servicePart = proc.serviceName
    ? ` and its associated Windows Service "${proc.serviceName}"`
    : "";
  return {
    id: `process-${proc.pid}-${proc.sha256Hash.slice(0, 8)}`,
    kind: proc.serviceName ? "service" : "process",
    title: proc.serviceName ? `${proc.name} (${proc.serviceName})` : proc.name,
    subtitle: `PID ${proc.pid} · ${proc.exePath}`,
    details: {
      pid: proc.pid,
      executableName: proc.name,
      exePath: proc.exePath,
      serviceName: proc.serviceName,
      category: profile?.category ?? "unknown",
      riskLevel: profile?.riskLevel ?? "unknown",
      isSigned: proc.isSigned,
      signatureMethod: proc.signatureMethod,
      isFalseIdle: proc.isFalseIdle,
      falseIdleReasons: proc.falseIdleReasons,
      verdict,
      runtimeState: proc.runtimeState,
    },
    prompt: `Tell me about the Windows process "${proc.name}" (PID ${proc.pid}, path: ${proc.exePath}, category: ${profile?.category ?? "unknown"}, policy verdict: ${verdict})${servicePart}. What does it do, is it safe to demote/suspend/terminate, and what should I watch out for?`,
  };
}

export const LiveProcessesView: React.FC<LiveProcessesViewProps> = ({
  processes,
  profiles,
  config,
  isTriaging,
  onTriageProcesses,
  onAddAndTriageCustom,
  onExecuteAction,
  onAskAdvisor,
  onAskHelp,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<ProcessFilter>("all");
  const [selectedPid, setSelectedPid] = useState<number | null>(
    processes[0]?.pid ?? null
  );
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [customName, setCustomName] = useState("RzSynapse.exe");
  const [customPath, setCustomPath] = useState(
    "C:\\Program Files (x86)\\Razer\\Synapse3\\WPFProcessing\\Razer Central\\RzSynapse.exe"
  );
  const [customCmdline, setCustomCmdline] = useState("RzSynapse.exe --minimized");
  const [customParent, setCustomParent] = useState("RazerCentralService.exe");
  const [customHash, setCustomHash] = useState(
    "77112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
  );

  const filteredProcesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return processes.filter((proc) => {
      if (proc.runtimeState === "terminated") return false;
      const profile = profiles[proc.sha256Hash];
      const isProtected = Boolean(checkSafetyProtection(proc, config));
      const isUnknown = !profile || profile.category === "unknown";

      if (filter === "unknown" && !isUnknown) return false;
      if (filter === "protected" && !isProtected && profile?.category !== "core_os")
        return false;
      if (filter === "false_idle" && !proc.isFalseIdle) return false;
      if (filter === "suspended" && proc.runtimeState !== "suspended") return false;

      if (!q) return true;
      return (
        proc.name.toLowerCase().includes(q) ||
        proc.exePath.toLowerCase().includes(q) ||
        String(proc.pid).includes(q) ||
        proc.sha256Hash.toLowerCase().includes(q) ||
        (proc.serviceName || "").toLowerCase().includes(q) ||
        (profile?.category || "").toLowerCase().includes(q)
      );
    });
  }, [processes, profiles, config, searchQuery, filter]);

  const selectedProc = useMemo(
    () =>
      processes.find((p) => p.pid === selectedPid) ??
      filteredProcesses[0] ??
      null,
    [processes, filteredProcesses, selectedPid]
  );

  const selectedProfile = selectedProc
    ? profiles[selectedProc.sha256Hash]
    : undefined;

  const selectedDecision = selectedProc
    ? evaluatePolicy(selectedProc, selectedProfile, config)
    : null;

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    await onAddAndTriageCustom({
      name: customName.trim(),
      exePath: customPath.trim(),
      cmdline: customCmdline.trim(),
      parentProcess: customParent.trim(),
      sha256Hash: customHash.trim(),
    });
    setShowCustomForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Live Process Telemetry
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Authenticode verification, WASAPI & socket false-idleness inspection, and SCM Hydra guardrails. Click ? on any process or service to ask the advisor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showCustomForm ? "Close Binary Form" : "Inspect Custom Binary"}</span>
        </button>
      </div>

      {/* Custom Binary Triage Form */}
      {showCustomForm && (
        <form
          onSubmit={handleCustomSubmit}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Submit Unknown Windows Executable for Gemini Search Grounding
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Evaluated server-side via Google Search Grounding
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Executable Name
              </span>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Parent Process
              </span>
              <input
                type="text"
                value={customParent}
                onChange={(e) => setCustomParent(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 text-xs md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Full Executable Path
              </span>
              <input
                type="text"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Command Line
              </span>
              <input
                type="text"
                value={customCmdline}
                onChange={(e) => setCustomCmdline(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                SHA-256 Hash
              </span>
              <input
                type="text"
                required
                value={customHash}
                onChange={(e) => setCustomHash(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="rounded-md border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isTriaging}
              className="inline-flex items-center gap-2 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
            >
              {isTriaging ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Add & Run Gemini Triage</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Segmented Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by executable, service, PID, or SHA-256..."
            aria-label="Filter processes"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Process filter"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#111827] p-1 overflow-x-auto"
        >
          {(
            [
              { id: "all", label: "All Active" },
              { id: "unknown", label: "Unclassified" },
              { id: "false_idle", label: "False-Idle Shielded" },
              { id: "protected", label: "OS Protected" },
              { id: "suspended", label: "Suspended" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Telemetry Data Grid + Inspector Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">Executable</th>
                <th className="px-3 py-3 font-medium text-right">PID</th>
                <th className="px-3 py-3 font-medium">Signature / Guard</th>
                <th className="px-3 py-3 font-medium">Classification</th>
                <th className="px-3 py-3 font-medium text-right">CPU</th>
                <th className="px-3 py-3 font-medium text-right">Memory</th>
                <th className="px-3 py-3 font-medium">Verdict</th>
                <th className="px-4 py-3 font-medium text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {filteredProcesses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No processes match the current search or filter.
                  </td>
                </tr>
              ) : (
                filteredProcesses.map((proc) => {
                  const profile = profiles[proc.sha256Hash];
                  const decision = evaluatePolicy(proc, profile, config);
                  const isProtected = Boolean(checkSafetyProtection(proc, config));
                  const isUnknown = !profile || profile.category === "unknown";
                  const isSelected = selectedProc?.pid === proc.pid;

                  return (
                    <tr
                      key={proc.pid}
                      onClick={() => setSelectedPid(proc.pid)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-slate-100 dark:bg-slate-800/70"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <td className="px-4 py-2.5 max-w-[200px]">
                        <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {proc.name}
                        </div>
                        <div className="truncate font-mono text-[11px] text-slate-500">
                          {proc.runtimeState === "suspended"
                            ? "Suspended"
                            : proc.runtimeState === "demoted"
                            ? "Demoted (Low I/O)"
                            : proc.serviceName
                            ? `SCM: ${proc.serviceName}`
                            : "User-mode"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {proc.pid}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <Shield className="h-3 w-3" aria-hidden="true" />
                            <span>OS Protected</span>
                          </span>
                        ) : proc.isSigned ? (
                          <span className="text-slate-700 dark:text-slate-300">
                            {proc.signatureMethod} · signed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>Unsigned</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {isUnknown ? (
                          <span className="text-sky-600 dark:text-sky-400 font-medium">
                            Unclassified
                          </span>
                        ) : (
                          <span className="text-slate-700 dark:text-slate-300">
                            {profile.category}
                            {proc.isFalseIdle ? " · Active I/O" : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {proc.runtimeState === "suspended"
                          ? "0.0%"
                          : `${proc.cpuPercent.toFixed(1)}%`}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {proc.memoryMb.toFixed(1)} MB
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {decision.verdict}
                      </td>
                      <td
                        className="px-4 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <HelpTrigger
                            onAskHelp={onAskHelp}
                            topic={buildProcessHelpTopic(proc, profile, decision.verdict)}
                          />
                          {isUnknown && (
                            <button
                              type="button"
                              disabled={isTriaging}
                              onClick={() => onTriageProcesses([proc])}
                              className="rounded border border-sky-500/40 bg-sky-50 dark:bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/20 disabled:opacity-50"
                            >
                              Triage
                            </button>
                          )}
                          {proc.runtimeState === "suspended" ? (
                            <button
                              type="button"
                              title="Resume process (NtResumeProcess)"
                              onClick={() => onExecuteAction("RESUME", proc)}
                              className="rounded border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 p-1.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                            >
                              <Play className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              title="Suspend process (NtSuspendProcess)"
                              onClick={() => onExecuteAction("SUSPEND", proc)}
                              className="rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              <Pause className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Demote CPU & I/O priority"
                            onClick={() => onExecuteAction("DEMOTE", proc)}
                            className="rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            title="Terminate process (enforces OS guardrails & Hydra avoidance)"
                            onClick={() => onExecuteAction("TERMINATE", proc)}
                            className="rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1.5 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Selected Process Inspector */}
        <aside className="xl:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5 self-start">
          {selectedProc ? (
            <>
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">
                        {selectedProc.name}
                      </h2>
                      <HelpTrigger
                        onAskHelp={onAskHelp}
                        topic={buildProcessHelpTopic(
                          selectedProc,
                          selectedProfile,
                          selectedDecision?.verdict ?? "IGNORE"
                        )}
                      />
                    </div>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      PID {selectedProc.pid} · PPID {selectedProc.ppid} ({selectedProc.parentProcess})
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(!selectedProfile || selectedProfile.category === "unknown") && (
                      <button
                        type="button"
                        disabled={isTriaging}
                        onClick={() => onTriageProcesses([selectedProc])}
                        className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Triage
                      </button>
                    )}
                    {onAskAdvisor && (
                      <button
                        type="button"
                        onClick={() => onAskAdvisor(selectedProc)}
                        className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        Ask Advisor
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <dl className="space-y-3 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Executable Path</dt>
                  <dd className="mt-0.5 break-all font-mono text-slate-800 dark:text-slate-200">
                    {selectedProc.exePath}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">SHA-256 Digest</dt>
                  <dd className="mt-0.5 break-all font-mono text-slate-700 dark:text-slate-300">
                    {selectedProc.sha256Hash}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Command Line</dt>
                  <dd className="mt-0.5 break-all font-mono text-slate-700 dark:text-slate-300">
                    {selectedProc.cmdline.join(" ")}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <dt className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <span>Authenticode</span>
                      <HelpTrigger
                        onAskHelp={onAskHelp}
                        topic={{
                          id: `auth-${selectedProc.pid}`,
                          kind: "process",
                          title: `Authenticode Signature · ${selectedProc.name}`,
                          subtitle: selectedProc.isSigned
                            ? `${selectedProc.signatureMethod} (${selectedProc.publisherName || "Verified"})`
                            : "Unsigned Binary",
                          details: {
                            executableName: selectedProc.name,
                            isSigned: selectedProc.isSigned,
                            isMicrosoftSigned: selectedProc.isMicrosoftSigned,
                            signatureMethod: selectedProc.signatureMethod,
                            publisherName: selectedProc.publisherName,
                          },
                          prompt: `Explain the Authenticode signature status of "${selectedProc.name}" (${selectedProc.isSigned ? `${selectedProc.signatureMethod} signed by ${selectedProc.publisherName || "Verified"}` : "Unsigned Binary"}). How does SentinelProc treat this signature status for safety guardrails?`,
                        }}
                      />
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                      {selectedProc.isSigned
                        ? `${selectedProc.signatureMethod} (${selectedProc.publisherName || "Verified"})`
                        : "Unsigned Binary"}
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <span>SCM Service Owner</span>
                      <HelpTrigger
                        onAskHelp={onAskHelp}
                        topic={{
                          id: `service-${selectedProc.pid}-${selectedProc.serviceName || "none"}`,
                          kind: "service",
                          title: selectedProc.serviceName
                            ? `SCM Service: ${selectedProc.serviceName}`
                            : `SCM Service Check · ${selectedProc.name}`,
                          subtitle: selectedProc.serviceName
                            ? `Hosted by ${selectedProc.name} (PID ${selectedProc.pid})`
                            : "Standalone user-mode process (no SCM service)",
                          details: {
                            executableName: selectedProc.name,
                            pid: selectedProc.pid,
                            serviceName: selectedProc.serviceName,
                            hydraAvoidanceEnabled: config.hydraAvoidanceEnabled,
                          },
                          prompt: selectedProc.serviceName
                            ? `Explain the Windows SCM service "${selectedProc.serviceName}" hosted by "${selectedProc.name}" (PID ${selectedProc.pid}). What does this service do, why does SCM Hydra avoidance matter if I try to terminate it, and is suspending it safe?`
                            : `"${selectedProc.name}" (PID ${selectedProc.pid}) shows no SCM Service Owner. Explain what that means compared to a Windows Service process and whether it can still have a Task Scheduler or parent watchdog.`,
                        }}
                      />
                    </dt>
                    <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                      {selectedProc.serviceName || "None (Standalone)"}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <span>False-Idleness Inspection</span>
                    <HelpTrigger
                      onAskHelp={onAskHelp}
                      topic={{
                        id: `false-idle-${selectedProc.pid}`,
                        kind: "process",
                        title: `False-Idleness Status · ${selectedProc.name}`,
                        subtitle: selectedProc.isFalseIdle
                          ? `Shielded (${selectedProc.falseIdleReasons.join(", ")})`
                          : `Idle-eligible (${selectedProc.ioBytesDelta} B delta)`,
                        details: {
                          executableName: selectedProc.name,
                          isFalseIdle: selectedProc.isFalseIdle,
                          falseIdleReasons: selectedProc.falseIdleReasons,
                          ioBytesDelta: selectedProc.ioBytesDelta,
                          thresholdBytes: config.falseIdlenessIoThresholdBytes,
                        },
                        prompt: `Explain the False-Idleness inspection result for "${selectedProc.name}" (PID ${selectedProc.pid}): ${selectedProc.isFalseIdle ? `Shielded due to ${selectedProc.falseIdleReasons.join(", ")}` : `Idle-eligible with ${selectedProc.ioBytesDelta} B I/O delta (threshold ${config.falseIdlenessIoThresholdBytes} B)`}. How does this protect active workloads?`,
                      }}
                    />
                  </dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedProc.isFalseIdle
                      ? `Shielded: ${selectedProc.falseIdleReasons.join(" · ")}`
                      : `Idle-eligible (I/O delta ${selectedProc.ioBytesDelta} B)`}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  AI Knowledge Profile
                </div>
                {selectedProfile && selectedProfile.category !== "unknown" ? (
                  <div className="space-y-2 text-xs">
                    <div className="text-slate-600 dark:text-slate-400">
                      {selectedProfile.publisherName || "Unknown Publisher"} ·{" "}
                      {selectedProfile.category} · Risk: {selectedProfile.riskLevel}
                    </div>
                    <p className="leading-relaxed text-slate-800 dark:text-slate-200">
                      {selectedProfile.summary}
                    </p>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      safe_to_suspend={String(selectedProfile.safeToSuspend)} · safe_to_kill=
                      {String(selectedProfile.safeToKill)}
                      {selectedProfile.respawnWatchdogService
                        ? ` · watchdog=${selectedProfile.respawnWatchdogService}`
                        : ""}
                    </div>
                    {selectedProfile.sourceUrls.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {selectedProfile.sourceUrls.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-sky-600 dark:text-sky-400 hover:underline truncate"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Binary hash has not been classified yet. Click Triage with Gemini to identify vendor, category, and watchdog services via Google Search Grounding.
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Select a process row to inspect telemetry.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
};
