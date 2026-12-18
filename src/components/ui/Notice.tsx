import type { ReactNode } from "react";

type Tone = "info" | "warn" | "ok" | "danger";

const tones: Record<Tone, string> = {
  info: "border-info-ink/20 border-l-info-ink bg-info-tint text-info-ink",
  warn: "border-warn-ink/20 border-l-warn-ink bg-warn-tint text-warn-ink",
  ok: "border-ok-ink/20 border-l-ok-ink bg-ok-tint text-ok-ink",
  danger: "border-danger/20 border-l-danger bg-danger-tint text-danger",
};

/**
 * Inline message. `live` makes it a status region so screen readers announce changes;
 * use it for form results, not for static explanations.
 */
export function Notice({
  tone = "info",
  title,
  children,
  live = false,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  live?: boolean;
}) {
  return (
    <div
      role={live ? (tone === "danger" ? "alert" : "status") : undefined}
      className={`rounded-[var(--radius-control)] border border-l-4 px-4 py-3 text-sm leading-6 ${tones[tone]}`}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div>{children}</div>
    </div>
  );
}
