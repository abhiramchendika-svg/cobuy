"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState, useId, useState } from "react";
import { memberAction } from "@/app/actions/workspace";
import type { FormState } from "@/app/actions/auth";
import { Checkbox } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function MemberActions({
  groupId,
  memberId,
  name,
  role,
  isYou,
}: {
  groupId: string;
  memberId: string;
  name: string;
  role: "owner" | "member";
  isYou: boolean;
}) {
  const [state, action] = useActionState<FormState, FormData>(memberAction, { status: "idle" });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <ActionForm action={action}>
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="memberId" value={memberId} />
          <input type="hidden" name="op" value={role === "owner" ? "make_member" : "make_owner"} />
          <SubmitButton variant="secondary" pendingLabel="Saving…" className="min-h-11 px-4 text-sm">
            {role === "owner" ? (isYou ? "Step down to member" : "Change to member") : "Make owner"}
            <span className="sr-only"> ({name})</span>
          </SubmitButton>
        </ActionForm>
        {role === "member" && !isYou && !confirmRemove && (
          <button
            type="button"
            onClick={() => setConfirmRemove(true)}
            className="min-h-11 rounded-[var(--radius-control)] border border-line-strong px-4 text-sm font-semibold text-danger hover:bg-danger-tint"
          >
            Remove<span className="sr-only"> {name}</span>
          </button>
        )}
      </div>
      {confirmRemove && (
        <ActionForm action={action} className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-danger/40 p-3">
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="memberId" value={memberId} />
          <input type="hidden" name="op" value="remove" />
          <Checkbox id={`${id}-confirm`} name="confirm" error={state.status === "error" ? state.fieldErrors?.confirm : undefined}>
            Remove {name} from the group. They’ll lose access; what they added stays with the group.
          </Checkbox>
          <div className="flex flex-wrap gap-3">
            <SubmitButton variant="danger" pendingLabel="Removing…" className="min-h-11 px-4 text-sm">
              Remove {name}
            </SubmitButton>
            <button type="button" onClick={() => setConfirmRemove(false)} className="text-sm text-brand underline underline-offset-4">
              Keep {name}
            </button>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
