"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { createHandoffAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { Checkbox, SelectField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function HandoffForm({
  groupId,
  partnerId,
  partnerName,
  summaryAllowed,
  items,
  scenarios,
  notice,
}: {
  groupId: string;
  partnerId: string;
  partnerName: string;
  summaryAllowed: boolean;
  items: { key: string; label: string; preview: string | null }[];
  scenarios: { id: string; name: string }[];
  notice: readonly string[];
}) {
  const [state, action] = useActionState<FormState, FormData>(createHandoffAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="partnerId" value={partnerId} />

      {summaryAllowed ? (
        <>
          <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-1 text-base font-semibold text-ink">Which of your own details to include (optional)</legend>
            {items.map((i) => (
              <Checkbox key={i.key} id={`field-${i.key}`} name="fields" value={i.key} disabled={!i.preview}>
                {i.label}
                <span className="block text-sm text-ink-muted">{i.preview ?? "You haven’t answered this in Your goals."}</span>
              </Checkbox>
            ))}
          </fieldset>
          {scenarios.length > 0 && (
            <SelectField id="scenarioId" name="scenarioId" label="Include a group scenario (optional)" defaultValue="">
              <option value="">No scenario</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
          )}
        </>
      ) : (
        <Notice tone="info">
          For banks and housing finance companies you can take their contact details only, for now. Tell them what you want
          to share when you speak to them.
        </Notice>
      )}

      <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line-strong p-4">
        <p className="text-base font-semibold text-ink">How this works</p>
        <ul className="list-disc pl-5 text-sm leading-6 text-ink">
          {notice.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <Checkbox id="consent" name="consent" value="yes" error={e.consent}>
          I understand, and I choose to prepare this for {partnerName}.
        </Checkbox>
      </div>
      <div>
        <SubmitButton pendingLabel="Preparing…">{summaryAllowed ? "Prepare my summary" : "Show contact details"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
