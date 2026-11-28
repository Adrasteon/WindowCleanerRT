import React from "react";
import { Loader2, SearchCheck, Settings } from "lucide-react";

export type WorkspaceTab =
  | "audits"
  | "processes"
  | "cache"
  | "policy"
  | "advisor"
  | "settings";

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  unclassifiedCount: number;
  isTriaging: boolean;
  onTriageUnknowns: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "audits", label: "Audit Queue" },
  { id: "processes", label: "Live Processes" },
  { id: "cache", label: "Binary Cache" },
  { id: "policy", label: "Policy Matrix" },
  { id: "advisor", label: "AI Advisor" },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  unclassifiedCount,
  isTriaging,
  onTriageUnknowns,
}) => {
  const isSettingsActive = activeTab === "settings";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onSelectTab("audits")}
          className="text-left text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm"
        >
          SentinelProc
        </button>

        <nav aria-label="Primary sections" className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm ${
                  isActive
                    ? "text-slate-900 dark:text-slate-50"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-sky-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isTriaging || unclassifiedCount === 0}
            onClick={onTriageUnknowns}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-400 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {isTriaging ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Triaging Batch...</span>
              </>
            ) : (
              <>
                <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {unclassifiedCount > 0
                    ? `Triage Unknowns (${unclassifiedCount})`
                    : "All Binaries Classified"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("settings")}
            aria-label="Open Settings"
            aria-current={isSettingsActive ? "page" : undefined}
            title="Settings"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              isSettingsActive
                ? "border-sky-500/60 bg-sky-50 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
