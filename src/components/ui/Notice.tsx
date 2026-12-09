import type { ReactNode } from "react";

type Tone = "info" | "warn" | "ok" | "danger";

const tones: Record<Tone, string> = {
  info: "border-info-ink/30 bg-info-tint text-info-ink",
  warn: "border-warn-ink/30 bg-warn-tint text-warn-ink",
  ok: "border-ok-ink/30 bg-ok-tint text-ok-ink",
  danger: "border-danger/30 bg-danger-tint text-danger",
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
      className={`rounded-[var(--radius-control)] border px-4 py-3 text-sm leading-6 ${tones[tone]}`}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div>{children}</div>
    </div>
  );
}
