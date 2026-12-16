"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { cancelEntryAction } from "@/app/actions/ledger";
import type { FormState } from "@/app/actions/auth";
import { Checkbox, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function CancelEntryForm({ groupId, entryId, idempotencyKey }: { groupId: string; entryId: string; idempotencyKey: string }) {
  const [state, action] = useActionState<FormState, FormData>(cancelEntryAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="entryId" value={entryId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <TextField id="cancelReason" name="reason" label="Why cancel it?" hint="For example “Entered twice”." maxLength={300} error={e.cancelReason} />
      <Checkbox id="confirm" name="confirm" error={e.confirm}>
        Cancel this entry. It stays in the history, marked as cancelled, and stops counting towards who owes whom.
      </Checkbox>
      <div>
        <SubmitButton variant="danger" pendingLabel="Cancelling…">
          Cancel entry
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
