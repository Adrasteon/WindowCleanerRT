import React from "react";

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

export const FormattedMessageBody: React.FC<{ text: string }> = ({ text }) => {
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
};
