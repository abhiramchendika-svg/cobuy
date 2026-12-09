"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { createScenarioAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function NewScenarioForm({ groupId }: { groupId: string }) {
  const [state, action] = useActionState<FormState, FormData>(createScenarioAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <TextField
        id="scenario-name"
        name="name"
        label="Scenario name"
        hint="For example “2BHK in Kondapur, 20 years”."
        maxLength={80}
        required
        error={e.name}
      />
      <div>
        <SubmitButton pendingLabel="Creating…">Create scenario</SubmitButton>
      </div>
    </ActionForm>
  );
}
