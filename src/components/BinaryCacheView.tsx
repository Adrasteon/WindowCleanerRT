import React, { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { HelpTopic, ProcessProfile, UserOverride } from "../types/sentinel";
import { HelpTrigger } from "./HelpTrigger";

interface BinaryCacheViewProps {
  profiles: Record<string, ProcessProfile>;
  onChangeOverride: (sha256Hash: string, override: UserOverride) => void;
  onAskHelp: (topic: HelpTopic) => void;
}

export const BinaryCacheView: React.FC<BinaryCacheViewProps> = ({
  profiles,
  onChangeOverride,
  onAskHelp,
}) => {
  const [query, setQuery] = useState("");

  const profileList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(profiles)
      .filter((p) => {
        if (!q) return true;
        return (
          p.executableName.toLowerCase().includes(q) ||
          p.publisherName.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sha256Hash.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [profiles, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            SHA-256 Binary Knowledge Cache
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Cached AI verdicts and persistent user overrides stored by cryptographic file digest.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search binary name or SHA-256..."
            aria-label="Search binary cache"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-white dark:bg-[#111827] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {profileList.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No cached binary profiles match your search query.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          {profileList.map((prof) => (
            <div
              key={prof.sha256Hash}
              className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                  <span className="font-semibold text-slate-900 dark:text-slate-50">
                    {prof.executableName}
                  </span>
                  <HelpTrigger
                    onAskHelp={onAskHelp}
                    topic={{
                      id: `binary-${prof.sha256Hash.slice(0, 12)}`,
                      kind: prof.respawnWatchdogService ? "service" : "binary",
                      title: prof.executableName,
                      subtitle: `${prof.publisherName || "Unknown Publisher"} · ${prof.category} · Override: ${prof.userOverride}`,
                      details: {
                        sha256Hash: prof.sha256Hash,
                        category: prof.category,
                        riskLevel: prof.riskLevel,
                        safeToSuspend: prof.safeToSuspend,
                        safeToKill: prof.safeToKill,
                        watchdogService: prof.respawnWatchdogService,
                        userOverride: prof.userOverride,
                      },
                      prompt: `Provide details on cached binary "${prof.executableName}" (publisher: ${prof.publisherName || "Unknown"}, category: ${prof.category}, risk: ${prof.riskLevel}${prof.respawnWatchdogService ? `, watchdog service: ${prof.respawnWatchdogService}` : ""}). What override (${prof.userOverride}) makes the most sense for it?`,
                    }}
                  />
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {prof.publisherName || "Unknown Publisher"}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-600 dark:text-slate-300">{prof.category}</span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Risk: {prof.riskLevel}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                    {prof.sha256Hash.slice(0, 16)}
                  </span>
                </div>

                <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {prof.summary || "Awaiting summary."}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">
                    safe_to_suspend: {String(prof.safeToSuspend)}
                  </span>
                  <span className="font-mono">
                    safe_to_kill: {String(prof.safeToKill)}
                  </span>
                  {prof.respawnWatchdogService && (
                    <span className="font-mono text-amber-600 dark:text-amber-400">
                      Watchdog: {prof.respawnWatchdogService}
                    </span>
                  )}
                  {prof.sourceUrls.slice(0, 2).map((src, i) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      <span>Source [{i + 1}]</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Override</span>
                  <select
                    value={prof.userOverride}
                    onChange={(e) =>
                      onChangeOverride(
                        prof.sha256Hash,
                        e.target.value as UserOverride
                      )
                    }
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="none">none (Follow Policy)</option>
                    <option value="always_allow">always_allow</option>
                    <option value="always_suspend">always_suspend</option>
                    <option value="always_kill">always_kill</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
