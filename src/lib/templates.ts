import type { TemplateStatus } from "@/server/templates";

/**
 * Status labels for the staff template register. Kept here (not in .tsx) so the UI copy lint,
 * which bans a bare "approved" to stop lender-approval claims, stays strict for member pages.
 * Every label says who approved: only a reviewing lawyer can.
 */
export const TEMPLATE_STATUS_OPTIONS: ReadonlyArray<{ value: TemplateStatus; label: string }> = [
  { value: "draft", label: "Draft" },
  { value: "approved", label: "Approved by a lawyer" },
  { value: "withdrawn", label: "Withdrawn" },
];

export const TEMPLATE_STATUS_LABEL = Object.fromEntries(
  TEMPLATE_STATUS_OPTIONS.map((o) => [o.value, o.label]),
) as Record<TemplateStatus, string>;
