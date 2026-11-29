import React from "react";
import { HelpCircle } from "lucide-react";
import { HelpTopic } from "../types/sentinel";

interface HelpTriggerProps {
  topic: HelpTopic;
  onAskHelp: (topic: HelpTopic) => void;
  size?: "sm" | "md";
  className?: string;
}

export const HelpTrigger: React.FC<HelpTriggerProps> = ({
  topic,
  onAskHelp,
  size = "sm",
  className = "",
}) => {
  const iconSize = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  const boxSize = size === "md" ? "h-7 w-7" : "h-6 w-6";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAskHelp(topic);
      }}
      aria-label={`Ask AI help about ${topic.title}`}
      title={`Ask AI about ${topic.title}`}
      className={`inline-flex ${boxSize} items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-sky-50 hover:text-sky-600 dark:text-slate-500 dark:hover:bg-sky-500/15 dark:hover:text-sky-400 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${className}`}
    >
      <HelpCircle className={iconSize} aria-hidden="true" />
    </button>
  );
};
