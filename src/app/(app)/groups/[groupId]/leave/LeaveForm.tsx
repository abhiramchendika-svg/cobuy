"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import Link from "next/link";
import { useActionState } from "react";
import { leaveGroupAction } from "@/app/actions/groups";
import type { FormState } from "@/app/actions/auth";
import { Checkbox } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function LeaveForm({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [state, action] = useActionState<FormState, FormData>(leaveGroupAction, { status: "idle" });
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <Checkbox id="confirm" name="confirm" error={errors.confirm}>
        I understand I’ll lose access to “{groupName}”. Records I added stay with the group.
      </Checkbox>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton variant="danger" pendingLabel="Leaving…">
          Leave group
        </SubmitButton>
        <Link href={`/groups/${groupId}`} className="text-base text-brand underline underline-offset-4">
          Cancel
        </Link>
      </div>
    </ActionForm>
  );
}
