"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { archiveScenarioAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { Checkbox } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function ArchiveScenarioForm({ groupId, scenarioId, name }: { groupId: string; scenarioId: string; name: string }) {
  const [state, action] = useActionState<FormState, FormData>(archiveScenarioAction, { status: "idle" });
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 self-start rounded-[var(--radius-control)] border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-canvas"
      >
        Archive this scenario
      </button>
    );
  }
  return (
    <ActionForm action={action} className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line-strong p-3">
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <Checkbox id="archive-confirm" name="confirm" value="yes" error={state.status === "error" ? state.fieldErrors?.confirm : undefined}>
        Archive “{name}” for everyone in the group. It will no longer be listed.
      </Checkbox>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="secondary" pendingLabel="Archiving…" className="min-h-11 px-4 text-sm">
          Archive scenario
        </SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-4 text-sm font-semibold text-brand underline underline-offset-4">
          Keep it
        </button>
      </div>
    </ActionForm>
  );
}
