"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { recordRepaymentAction } from "@/app/actions/ledger";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export interface RepaymentDefaults {
  occurredOn: string;
  amount: string;
  paidBy: string;
  paidTo: string;
  note: string;
}

export function RepaymentForm({
  groupId,
  idempotencyKey,
  people,
  d,
  today,
  correctsEntryId,
}: {
  groupId: string;
  idempotencyKey: string;
  people: { userId: string; name: string }[];
  d: RepaymentDefaults;
  today: string;
  correctsEntryId?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(recordRepaymentAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {correctsEntryId && <input type="hidden" name="correctsEntryId" value={correctsEntryId} />}
      {correctsEntryId && (
        <TextField
          id="reason"
          name="reason"
          label="What are you correcting?"
          hint="Kept with the history so everyone can see why it changed."
          maxLength={300}
          error={e.reason}
        />
      )}
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <SelectField id="paidBy" name="paidBy" label="Who paid" defaultValue={d.paidBy}>
          {people.map((p) => (
            <option key={p.userId} value={p.userId}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-col gap-1.5">
          <SelectField id="paidTo" name="paidTo" label="Who received it" defaultValue={d.paidTo}>
            {people.map((p) => (
              <option key={p.userId} value={p.userId}>
                {p.name}
              </option>
            ))}
          </SelectField>
          {e.paidTo && <p className="text-sm font-medium text-danger">{e.paidTo}</p>}
        </div>
      </div>
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <TextField id="occurredOn" name="occurredOn" type="date" label="Date paid" max={today} defaultValue={d.occurredOn} error={e.occurredOn} />
        <TextField id="amount" name="amount" label="Amount (₹)" inputMode="decimal" autoComplete="off" defaultValue={d.amount} error={e.amount} />
      </div>
      <TextField
        id="note"
        name="note"
        label="Supporting note (optional)"
        hint="For example “UPI on 3 Dec”. Don’t include bank account or UPI ID details."
        maxLength={1000}
        defaultValue={d.note}
        error={e.note}
      />
      <div>
        <SubmitButton pendingLabel="Saving…">{correctsEntryId ? "Save correction" : "Record repayment"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
