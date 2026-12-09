"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { addConfirmationAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { CONFIRMATION_HOW } from "@/lib/lenders";

export function ConfirmationForm({ groupId, today }: { groupId: string; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(addConfirmationAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <TextField id="lenderName" name="lenderName" label="Lender" hint="The bank or housing finance company." maxLength={80} error={e.lenderName} />
      <TextField id="product" name="product" label="Loan product (optional)" maxLength={120} error={e.product} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="whatConfirmed" className="text-base font-semibold text-ink">
          What they confirmed
        </label>
        <p id="whatConfirmed-hint" className="text-sm text-ink-muted">
          In their words if you can. For example “All three of us can apply together as co-applicants for this product.”
        </p>
        <textarea
          id="whatConfirmed"
          name="whatConfirmed"
          rows={3}
          maxLength={600}
          aria-describedby={["whatConfirmed-hint", e.whatConfirmed ? "whatConfirmed-error" : ""].filter(Boolean).join(" ")}
          aria-invalid={e.whatConfirmed ? true : undefined}
          className={`rounded-[var(--radius-control)] border bg-paper px-3 py-2 text-base text-ink ${e.whatConfirmed ? "border-danger" : "border-line-strong"}`}
        />
        {e.whatConfirmed && (
          <p id="whatConfirmed-error" className="text-sm font-medium text-danger">
            {e.whatConfirmed}
          </p>
        )}
      </div>
      <SelectField id="how" name="how" label="How they told you" defaultValue="">
        <option value="" disabled>
          Choose one
        </option>
        {Object.entries(CONFIRMATION_HOW).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      {e.how && <p className="-mt-3 text-sm font-medium text-danger">{e.how}</p>}
      <TextField id="confirmedOn" name="confirmedOn" type="date" label="Date" max={today} error={e.confirmedOn} />
      <div>
        <SubmitButton pendingLabel="Saving…">Add to the group’s record</SubmitButton>
      </div>
    </ActionForm>
  );
}
