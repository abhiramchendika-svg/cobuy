"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState } from "react";
import { requestSignInLink, type FormState } from "@/app/actions/auth";
import { TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function SignInForm() {
  const [state, action] = useActionState<FormState, FormData>(requestSignInLink, { status: "idle" });
  const fieldError = state.status === "error" ? state.fieldErrors?.email : undefined;
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && !fieldError && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <TextField
        id="email"
        name="email"
        type="email"
        label="Email address"
        hint="We’ll email you a link that signs you in. No password needed."
        autoComplete="email"
        inputMode="email"
        required
        error={fieldError}
      />
      <div aria-live="polite" className="sr-only">
        {fieldError}
      </div>
      <div>
        <SubmitButton pendingLabel="Sending link…">Email me a sign-in link</SubmitButton>
      </div>
    </ActionForm>
  );
}
