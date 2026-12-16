"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { recordDeedAction } from "@/app/actions/ledger";
import type { FormState } from "@/app/actions/auth";
import { Checkbox, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export interface DeedDefaults {
  deedReference: string;
  registeredOn: string;
  outsideOwners: boolean;
  note: string;
  shares: Record<string, string>;
}

export function DeedForm({
  groupId,
  idempotencyKey,
  replacesId,
  people,
  d,
  today,
}: {
  groupId: string;
  idempotencyKey: string;
  replacesId: string | null;
  people: { userId: string; name: string }[];
  d: DeedDefaults;
  today: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(recordDeedAction, { status: "idle" });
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
      {replacesId && <input type="hidden" name="replacesId" value={replacesId} />}
      {people.map((p) => (
        <input key={p.userId} type="hidden" name="person" value={p.userId} />
      ))}
      <TextField
        id="deedReference"
        name="deedReference"
        label="Deed reference"
        hint="The document number and Sub-Registrar office, as printed on the registered deed. For example: Document 1234/2026, SRO Gandipet."
        maxLength={120}
        defaultValue={d.deedReference}
        error={e.deedReference}
      />
      <TextField id="registeredOn" name="registeredOn" type="date" label="Date of registration" max={today} defaultValue={d.registeredOn} error={e.registeredOn} />
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="text-base font-semibold text-ink">Each person’s share, exactly as the deed states it</legend>
        <p className="text-sm text-ink-muted">Write it as a fraction (1/2) or a percentage (50%). Leave it blank for anyone the deed doesn’t name.</p>
        {e.shares && <p className="text-sm font-medium text-danger">{e.shares}</p>}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {people.map((p) => (
            <TextField
              key={p.userId}
              id={`share_${p.userId}`}
              name={`share_${p.userId}`}
              label={`${p.name}’s share`}
              autoComplete="off"
              defaultValue={d.shares[p.userId] ?? ""}
              error={e[`share_${p.userId}`]}
            />
          ))}
        </div>
        <Checkbox id="outsideOwners" name="outsideOwners" defaultChecked={d.outsideOwners}>
          The deed also names owners who aren’t in this group
        </Checkbox>
      </fieldset>
      <TextField id="note" name="note" label="Note (optional)" maxLength={500} defaultValue={d.note} error={e.note} />
      <Checkbox id="checked" name="checked" error={e.checked}>
        I’ve checked these against the registered sale deed.
      </Checkbox>
      <div>
        <SubmitButton pendingLabel="Saving…">{replacesId ? "Save corrected shares" : "Save deed shares"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
