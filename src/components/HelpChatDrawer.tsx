import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  HelpCircle,
  Loader2,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { ChatMessage, HelpTopic, HelpTopicKind } from "../types/sentinel";
import { FormattedMessageBody } from "./FormattedMessageBody";

interface HelpChatDrawerProps {
  isOpen: boolean;
  topic: HelpTopic | null;
  messages: ChatMessage[];
  isSending: boolean;
  speedMode: "balanced" | "fast";
  onChangeSpeedMode: (mode: "balanced" | "fast") => void;
  onSendMessage: (text: string, helpTopic?: HelpTopic | null) => Promise<void>;
  onResetThread: () => void;
  onOpenFullAdvisor: () => void;
  onClose: () => void;
}

const KIND_LABELS: Record<HelpTopicKind, string> = {
  setting: "Configuration Setting",
  process: "Running Process",
  service: "Windows Service (SCM)",
  policy: "Policy Rule",
  binary: "Cached Binary Profile",
};

function getFollowUpPrompts(topic: HelpTopic | null): string[] {
  if (!topic) return [];
  switch (topic.kind) {
    case "setting":
      return [
        `What value is recommended for "${topic.title}" during gaming vs. battery/idle?`,
        `How does "${topic.title}" apply to preferences.toml and the Windows desktop app?`,
      ];
    case "service":
      return [
        `If "${topic.title}" is stopped or suspended, will Windows SCM respawn it or affect stability?`,
        `Should I use NtSuspendProcess or disable "${topic.title}" instead of terminating?`,
      ];
    case "process":
      return [
        `Is "${topic.title}" safe to suspend or terminate right now?`,
        `Could "${topic.title}" trigger false-idleness or a watchdog respawn?`,
      ];
    case "policy":
      return [
        `How does Audit-First mode change "${topic.title}" behavior?`,
        `Which action is safest for "${topic.title}" in Default vs. Gaming mode?`,
      ];
    case "binary":
      return [
        `Should I keep policy defaults or set an override for "${topic.title}"?`,
        `Are there known watchdog services or side effects for "${topic.title}"?`,
      ];
    default:
      return [];
  }
}

export const HelpChatDrawer: React.FC<HelpChatDrawerProps> = ({
  isOpen,
  topic,
  messages,
  isSending,
  speedMode,
  onChangeSpeedMode,
  onSendMessage,
  onResetThread,
  onOpenFullAdvisor,
  onClose,
}) => {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen, topic?.id]);

  if (!isOpen) return null;

  const followUps = getFollowUpPrompts(topic);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput("");
    await onSendMessage(trimmed, topic);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={topic ? `Help chat for ${topic.title}` : "SentinelProc Contextual Help"}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-Over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] shadow-2xl">
        {/* Drawer Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400">
                <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Interactive Help · {topic ? KIND_LABELS[topic.kind] : "General"}
                </span>
              </div>
              <h2 className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-slate-50">
                {topic ? topic.title : "SentinelProc Help Advisor"}
              </h2>
              {topic?.subtitle && (
                <p className="mt-0.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                  {topic.subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close help drawer"
              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div
              role="group"
              aria-label="Help response mode"
              className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0B1120] p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeSpeedMode("balanced")}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  speedMode === "balanced"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Grounded
              </button>
              <button
                type="button"
                onClick={() => onChangeSpeedMode("fast")}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  speedMode === "fast"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Fast
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onResetThread}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={onOpenFullAdvisor}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <span>Open Full Advisor</span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Conversation Body */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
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
                    {isUser ? "You" : "SentinelProc Advisor"}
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
                  className={`max-w-[92%] rounded-lg border px-4 py-3 ${
                    isUser
                      ? "border-sky-300 bg-sky-50 text-slate-900 dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-slate-100"
                      : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                  }`}
                >
                  <FormattedMessageBody text={msg.text} />

                  {!isUser && msg.groundingSources && msg.groundingSources.length > 0 && (
                    <div className="mt-3 border-t border-slate-200 dark:border-slate-800 pt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>Sources:</span>
                      {msg.groundingSources.slice(0, 3).map((src, idx) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          <span>[{idx + 1}] {src.title.slice(0, 32)}</span>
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
              <span>
                {topic
                  ? `Looking up details for ${topic.title}...`
                  : "Analyzing context and verifying recommendations..."}
              </span>
            </div>
          )}
        </div>

        {/* Contextual Follow-Up Suggestions */}
        {followUps.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111827]/70 px-5 py-2.5 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ask a follow-up about this item
            </div>
            <div className="flex flex-col gap-1.5">
              {followUps.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(promptText, topic)}
                  className="truncate rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-slate-300 transition-colors hover:border-sky-400 hover:text-slate-900 dark:hover:border-sky-500/50 dark:hover:text-slate-100 disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] p-4"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(e);
                }
              }}
              placeholder={
                topic
                  ? `Ask a follow-up question about ${topic.title}...`
                  : "Ask about any setting, process, or Windows service..."
              }
              aria-label="Ask contextual help question"
              className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-400 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
