"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { confirmDeedAction } from "@/app/actions/ledger";
import type { FormState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function ConfirmDeedForm({ groupId, recordId, confirmed }: { groupId: string; recordId: string; confirmed: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(confirmDeedAction, { status: "idle" });
  return (
    <ActionForm action={action} className="flex flex-col gap-3" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="recordId" value={recordId} />
      <input type="hidden" name="op" value={confirmed ? "withdraw" : "confirm"} />
      <div>
        <SubmitButton variant={confirmed ? "quiet" : "primary"} pendingLabel="Saving…">
          {confirmed ? "Withdraw my confirmation" : "These match the deed"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
