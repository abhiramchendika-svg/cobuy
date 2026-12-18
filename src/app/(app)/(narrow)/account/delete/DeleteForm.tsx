"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import Link from "next/link";
import { useActionState } from "react";
import { requestDeletionAction } from "@/app/actions/account";
import type { FormState } from "@/app/actions/auth";
import { Checkbox } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function DeleteForm() {
  const [state, action] = useActionState<FormState, FormData>(requestDeletionAction, { status: "idle" });
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <Checkbox id="confirm" name="confirm" error={errors.confirm}>
        I want to delete my account. I understand I can cancel this request until it’s carried out.
      </Checkbox>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton variant="danger" pendingLabel="Sending request…">
          Request deletion
        </SubmitButton>
        <Link href="/account" className="text-base text-brand underline underline-offset-4">
          Cancel
        </Link>
      </div>
    </ActionForm>
  );
}
