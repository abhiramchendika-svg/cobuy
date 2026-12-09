"use client";

import { useState } from "react";

/** Copies text to the clipboard and announces the result politely. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"" | "copied" | "failed">("");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setStatus("copied");
          } catch {
            setStatus("failed");
          }
        }}
        className="min-h-11 rounded-[var(--radius-control)] bg-brand px-5 text-base font-semibold text-white hover:bg-brand-hover"
      >
        {label}
      </button>
      <span role="status" className="text-sm text-ink-muted">
        {status === "copied" ? "Copied." : status === "failed" ? "Couldn’t copy. Select the text and copy it yourself." : ""}
      </span>
    </div>
  );
}
