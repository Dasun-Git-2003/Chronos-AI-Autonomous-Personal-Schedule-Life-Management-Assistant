import React from "react";
import { cn } from "@/lib/utils";

/**
 * Safe, lightweight React Markdown renderer for chat messages.
 * Renders headings, **bold**, *italic*, `inline code`, and bulleted/numbered lists without HTML injection.
 */
function renderInline(text: string, inverse = false): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong
          key={`b-${keyIdx++}`}
          className={cn("font-semibold", inverse ? "text-white" : "text-foreground")}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em
          key={`i-${keyIdx++}`}
          className={cn("italic", inverse ? "text-white/95" : "text-foreground/95")}
        >
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-xs",
            inverse ? "bg-white/15 text-sky-100" : "bg-black/25 text-sky-300"
          )}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function ChatMarkdown({
  content,
  inverse = false,
}: {
  content: string;
  inverse?: boolean;
}) {
  const lines = content.split(/\r?\n/);

  return (
    <div className="space-y-1.5 text-sm leading-relaxed break-words [overflow-wrap:anywhere]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <p
              key={idx}
              className={cn(
                "pt-1 text-sm font-bold",
                inverse ? "text-white" : "text-foreground"
              )}
            >
              {renderInline(headingMatch[1], inverse)}
            </p>
          );
        }

        const bulletMatch = trimmed.match(/^[-•*]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span
                className={cn(
                  "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                  inverse ? "bg-sky-200" : "bg-violet-400"
                )}
              />
              <span className="min-w-0 flex-1">{renderInline(bulletMatch[1], inverse)}</span>
            </div>
          );
        }

        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span
                className={cn(
                  "shrink-0 font-mono text-xs font-semibold pt-0.5",
                  inverse ? "text-sky-200" : "text-violet-300"
                )}
              >
                {numberedMatch[1]}
              </span>
              <span className="min-w-0 flex-1">{renderInline(numberedMatch[2], inverse)}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInline(line, inverse)}</p>;
      })}
    </div>
  );
}
