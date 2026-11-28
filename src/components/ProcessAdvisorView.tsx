import React, { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Loader2,
  RotateCcw,
  Send,
} from "lucide-react";
import { evaluatePolicy } from "../engine/sentinelEngine";
import {
  ChatMessage,
  PolicyConfig,
  ProcessProfile,
  ProcessSnapshot,
} from "../types/sentinel";

interface ProcessAdvisorViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  speedMode: "balanced" | "fast";
  onChangeSpeedMode: (mode: "balanced" | "fast") => void;
  onSendMessage: (text: string) => Promise<void>;
  onResetThread: () => void;
  processes: ProcessSnapshot[];
  profiles: Record<string, ProcessProfile>;
  config: PolicyConfig;
  onExecuteAction: (
    action: "SUSPEND" | "RESUME" | "DEMOTE" | "TERMINATE",
    snapshot: ProcessSnapshot
  ) => void;
}

const QUICK_PROMPTS = [
  "Which unclassified processes are currently running and what actions do you recommend?",
  "Why is Spotify.exe shielded by false-idleness inspection?",
  "Should I suspend or terminate NvTelemetryContainer.exe given its SCM service?",
  "Review UpdaterHelper_unsigned.exe and tell me if it is safe to terminate.",
];

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[12px] text-sky-700 dark:text-sky-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function FormattedMessageBody({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1.5" />;
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span
                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-500 dark:bg-slate-400"
                aria-hidden="true"
              />
              <span>{renderInlineFormatting(trimmed.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={i} className="flex items-start gap-2 pl-1">
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400 mt-0.5 shrink-0">
                  {match[1]}
                </span>
                <span>{renderInlineFormatting(match[2])}</span>
              </div>
            );
          }
        }
        if (trimmed.startsWith("### ") || trimmed.startsWith("## ")) {
          const heading = trimmed.replace(/^#{2,3}\s+/, "");
          return (
            <div key={i} className="pt-1 font-semibold text-slate-900 dark:text-slate-100">
              {renderInlineFormatting(heading)}
            </div>
          );
        }
        return <p key={i}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

export const ProcessAdvisorView: React.FC<ProcessAdvisorViewProps> = ({
  messages,
  isSending,
  speedMode,
  onChangeSpeedMode,
  onSendMessage,
  onResetThread,
  processes,
  profiles,
  config,
  onExecuteAction,
}) => {
  const [input, setInput] = useState("");
  const [focusedPid, setFocusedPid] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const activeProcesses = processes.filter((p) => p.runtimeState !== "terminated");
  const focusedProc =
    activeProcesses.find((p) => p.pid === focusedPid) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput("");
    await onSendMessage(trimmed);
  };

  const handleAskAboutProcess = async (proc: ProcessSnapshot) => {
    setFocusedPid(proc.pid);
    if (isSending) return;
    const prof = profiles[proc.sha256Hash];
    const statusDesc =
      prof && prof.category !== "unknown"
        ? `currently classified as ${prof.category}`
        : "currently unclassified";
    await onSendMessage(
      `Identify ${proc.name} (PID ${proc.pid}, path: ${proc.exePath}, ${statusDesc}) and recommend whether I should ignore, demote, suspend, or terminate it under ${config.activeMode} mode.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Process Identification & Action Advisor
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Multi-turn assistant grounded in live telemetry, Authenticode state, and Google Search.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Advisor response mode"
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#111827] p-1"
          >
            <button
              type="button"
              onClick={() => onChangeSpeedMode("balanced")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                speedMode === "balanced"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Grounded (Hydrogen)
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeedMode("fast")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                speedMode === "fast"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              Fast (Flash Lite)
            </button>
          </div>

          <button
            type="button"
            onClick={onResetThread}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Thread</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Context & Quick-Ask Column */}
        <aside className="xl:col-span-4 space-y-5">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Inspect Running Process
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activeProcesses.length} active
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a binary to ask Gemini for identification and safe action guidance.
            </p>
            <div className="max-h-[260px] divide-y divide-slate-200 dark:divide-slate-800 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]">
              {activeProcesses.map((proc) => {
                const prof = profiles[proc.sha256Hash];
                const isUnknown = !prof || prof.category === "unknown";
                const decision = evaluatePolicy(proc, prof, config);
                const selected = focusedPid === proc.pid;

                return (
                  <button
                    key={proc.pid}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleAskAboutProcess(proc)}
                    className={`w-full px-3 py-2.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/60 disabled:opacity-60 ${
                      selected ? "bg-slate-200/70 dark:bg-slate-800/80" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {proc.name}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        PID {proc.pid}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={
                          isUnknown
                            ? "text-sky-600 dark:text-sky-400"
                            : "text-slate-500 dark:text-slate-400"
                        }
                      >
                        {isUnknown ? "Unclassified" : prof.category}
                      </span>
                      <span className="font-mono text-slate-500">
                        {decision.verdict}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {focusedProc && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {focusedProc.name}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {focusedProc.runtimeState}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {focusedProc.runtimeState === "suspended" ? (
                  <button
                    type="button"
                    onClick={() => onExecuteAction("RESUME", focusedProc)}
                    className="rounded-md border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                  >
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onExecuteAction("SUSPEND", focusedProc)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    Suspend
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onExecuteAction("DEMOTE", focusedProc)}
                  className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Demote I/O
                </button>
                <button
                  type="button"
                  onClick={() => onExecuteAction("TERMINATE", focusedProc)}
                  className="rounded-md border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70"
                >
                  Terminate
                </button>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Suggested Prompts
            </h2>
            <div className="space-y-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(q)}
                  className="block w-full rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-left text-xs leading-snug text-slate-700 dark:text-slate-300 transition-colors hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Scrollable Multi-Turn Conversation */}
        <section
          aria-label="Process advisor conversation"
          className="xl:col-span-8 flex h-[640px] flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Context: {config.activeMode} mode ·{" "}
              {config.auditOnly ? "Audit-First enabled" : "Auto-Enforce enabled"}
            </span>
            <span className="font-mono tabular-nums">
              {messages.length} message{messages.length === 1 ? "" : "s"}
            </span>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
          >
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {isUser ? "Operator" : "SentinelProc Advisor"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{msg.timestamp}</span>
                    {!isUser && msg.modelUsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500">{msg.modelUsed}</span>
                      </>
                    )}
                  </div>

                  <div
                    className={`max-w-[88%] rounded-lg border px-4 py-3 ${
                      isUser
                        ? "border-sky-300 bg-sky-50 text-slate-900 dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-slate-100"
                        : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200"
                    }`}
                  >
                    <FormattedMessageBody text={msg.text} />

                    {!isUser && msg.groundingSources && msg.groundingSources.length > 0 && (
                      <div className="mt-3 border-t border-slate-200 dark:border-slate-800 pt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>Sources:</span>
                        {msg.groundingSources.slice(0, 4).map((src, idx) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            <span>[{idx + 1}] {src.title.slice(0, 36)}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Analyzing process telemetry and verifying recommendations...</span>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-4"
          >
            <div className="flex items-end gap-3">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit(e);
                  }
                }}
                placeholder="Ask about an executable, false-idleness flag, or safe mitigation action..."
                aria-label="Message SentinelProc Advisor"
                className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-400 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
