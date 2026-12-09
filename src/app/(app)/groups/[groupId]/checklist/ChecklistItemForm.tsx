"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState } from "react";
import { updateChecklistAction } from "@/app/actions/workspace";
import type { FormState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { CHECKLIST_STATUS } from "@/lib/checklist";

export function ChecklistItemForm({
  groupId,
  itemKey,
  title,
  status,
  note,
}: {
  groupId: string;
  itemKey: string;
  title: string;
  status: string;
  note: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(updateChecklistAction, { status: "idle" });
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="key" value={itemKey} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`status-${itemKey}`} className="text-sm font-semibold text-ink">
          Status<span className="sr-only"> for {title}</span>
        </label>
        <select
          id={`status-${itemKey}`}
          name="status"
          defaultValue={status}
          className="min-h-11 max-w-xs rounded-[var(--radius-control)] border border-line-strong bg-paper px-3 text-base text-ink"
        >
          {Object.entries(CHECKLIST_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`note-${itemKey}`} className="text-sm font-semibold text-ink">
          Group notes<span className="sr-only"> for {title}</span>
        </label>
        <textarea
          id={`note-${itemKey}`}
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={note}
          className="rounded-[var(--radius-control)] border border-line-strong bg-paper px-3 py-2 text-base text-ink"
        />
        <p className="text-xs text-ink-muted">Everyone in the group can see these notes.</p>
      </div>
      <div>
        <SubmitButton variant="secondary" pendingLabel="Saving…" className="min-h-11 px-4 text-sm">
          Save<span className="sr-only"> {title}</span>
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
