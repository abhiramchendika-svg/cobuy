"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState } from "react";
import { createGroupAction } from "@/app/actions/groups";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function NewGroupForm({
  markets,
  idempotencyKey,
}: {
  markets: { id: string; city: string; stateName: string }[];
  idempotencyKey: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(createGroupAction, { status: "idle" });
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <TextField
        id="name"
        name="name"
        label="Group name"
        hint="Something everyone will recognise, like “Kondapur flat”."
        maxLength={80}
        required
        error={errors.name}
      />
      <SelectField
        id="marketId"
        name="marketId"
        label="Where are you looking?"
        hint="We’re starting with one city. Costs and rules differ by state, so this sets which ones apply."
        defaultValue={markets[0]?.id}
      >
        {markets.map((m) => (
          <option key={m.id} value={m.id}>
            {m.city}, {m.stateName}
          </option>
        ))}
      </SelectField>
      <div>
        <SubmitButton pendingLabel="Creating…">Create group</SubmitButton>
      </div>
    </ActionForm>
  );
}
