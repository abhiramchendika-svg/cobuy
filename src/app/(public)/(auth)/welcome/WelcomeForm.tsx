"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import Link from "next/link";
import { useActionState } from "react";
import { completeWelcome, type FormState } from "@/app/actions/auth";
import { Checkbox, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function WelcomeForm({ defaultName }: { defaultName: string }) {
  const [state, action] = useActionState<FormState, FormData>(completeWelcome, { status: "idle" });
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <TextField
        id="displayName"
        name="displayName"
        label="Your name"
        hint="Shown to people in groups you join."
        autoComplete="name"
        defaultValue={defaultName}
        maxLength={80}
        required
        error={errors.displayName}
      />
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 text-base font-semibold text-ink">Before you continue</legend>
        <Checkbox id="acceptTerms" name="acceptTerms" error={errors.acceptTerms}>
          I accept the{" "}
          <Link href="/legal/terms" target="_blank" className="text-brand underline underline-offset-4">
            terms of service
          </Link>
          .
        </Checkbox>
        <Checkbox id="acceptPrivacy" name="acceptPrivacy" error={errors.acceptPrivacy}>
          I’ve read the{" "}
          <Link href="/legal/privacy" target="_blank" className="text-brand underline underline-offset-4">
            privacy notice
          </Link>{" "}
          and agree to my information being used as it describes.
        </Checkbox>
      </fieldset>
      <div>
        <SubmitButton pendingLabel="Saving…">Continue</SubmitButton>
      </div>
    </ActionForm>
  );
}
