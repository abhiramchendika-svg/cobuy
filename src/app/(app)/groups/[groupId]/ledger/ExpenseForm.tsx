"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { recordExpenseAction } from "@/app/actions/ledger";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { LEDGER_CATEGORIES } from "@/lib/ledger";

export interface ExpenseDefaults {
  occurredOn: string;
  description: string;
  category: string;
  amount: string;
  paidBy: string;
  method: "equal" | "exact";
  included: string[];
  exact: Record<string, string>;
  note: string;
}

const control = "min-h-11 rounded-[var(--radius-control)] border bg-paper px-3 py-2 text-base text-ink";

export function ExpenseForm({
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
  d: ExpenseDefaults;
  today: string;
  correctsEntryId?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(recordExpenseAction, { status: "idle" });
  const [method, setMethod] = useState(d.method);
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
      {people.map((p) => (
        <input key={p.userId} type="hidden" name="person" value={p.userId} />
      ))}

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
        <TextField id="occurredOn" name="occurredOn" type="date" label="Date paid" max={today} defaultValue={d.occurredOn} error={e.occurredOn} />
        <TextField id="amount" name="amount" label="Amount (₹)" inputMode="decimal" autoComplete="off" defaultValue={d.amount} error={e.amount} />
      </div>
      <TextField id="description" name="description" label="What was it for?" maxLength={160} defaultValue={d.description} error={e.description} />
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <SelectField id="category" name="category" label="Category" defaultValue={d.category}>
          {Object.entries(LEDGER_CATEGORIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </SelectField>
        <SelectField id="paidBy" name="paidBy" label="Who paid" defaultValue={d.paidBy}>
          {people.map((p) => (
            <option key={p.userId} value={p.userId}>
              {p.name}
            </option>
          ))}
        </SelectField>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="text-base font-semibold text-ink">How to share it</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          {(
            [
              ["equal", "Equally between"],
              ["exact", "Exact amounts"],
            ] as const
          ).map(([value, label]) => (
            <div key={value} className="flex items-center gap-3">
              <input
                id={`method-${value}`}
                type="radio"
                name="splitMethod"
                value={value}
                checked={method === value}
                onChange={() => setMethod(value)}
                className="size-5 accent-[var(--color-brand)]"
              />
              <label htmlFor={`method-${value}`} className="text-base text-ink">
                {label}
              </label>
            </div>
          ))}
        </div>
        {e.split && (
          <p id="split-error" className="text-sm font-medium text-danger">
            {e.split}
          </p>
        )}
        {method === "equal" ? (
          <ul className="flex flex-col gap-2">
            {people.map((p) => (
              <li key={p.userId} className="flex items-center gap-3">
                <input
                  id={`in_${p.userId}`}
                  name={`in_${p.userId}`}
                  type="checkbox"
                  defaultChecked={d.included.includes(p.userId)}
                  className="size-5 accent-[var(--color-brand)]"
                />
                <label htmlFor={`in_${p.userId}`} className="text-base text-ink">
                  {p.name}
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {people.map((p) => (
              <TextField
                key={p.userId}
                id={`exact_${p.userId}`}
                name={`exact_${p.userId}`}
                label={`${p.name}’s part (₹)`}
                inputMode="decimal"
                autoComplete="off"
                defaultValue={d.exact[p.userId] ?? ""}
                error={e[`exact_${p.userId}`]}
              />
            ))}
          </div>
        )}
        <p className="text-sm text-ink-muted">This only records who carries the cost. It never changes anyone’s share of the home, which comes from the sale deed.</p>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="note" className="text-base font-semibold text-ink">
          Supporting note (optional)
        </label>
        <p id="note-hint" className="text-sm text-ink-muted">
          For example the receipt or bill number. Don’t include bank account or card numbers.
        </p>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={d.note}
          aria-describedby={["note-hint", e.note ? "note-error" : ""].filter(Boolean).join(" ")}
          aria-invalid={e.note ? true : undefined}
          className={`${control} ${e.note ? "border-danger" : "border-line-strong"}`}
        />
        {e.note && (
          <p id="note-error" className="text-sm font-medium text-danger">
            {e.note}
          </p>
        )}
      </div>
      <div>
        <SubmitButton pendingLabel="Saving…">{correctsEntryId ? "Save correction" : "Add expense"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
