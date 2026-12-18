"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { startGuest, type FormState } from "@/app/actions/auth";
import { Checkbox, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

const PENDING_INVITE_KEY = "cobuy.pendingInvite";

/** One step into the app: an optional name and the two notices. No email address. */
export function GuestStartForm() {
  const [state, action] = useActionState<FormState, FormData>(startGuest, { status: "idle" });
  const [hasInvite, setHasInvite] = useState(false);
  useEffect(() => {
    // Someone who opened an invitation first is taken back to it after starting.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHasInvite(!!localStorage.getItem(PENDING_INVITE_KEY));
  }, []);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="hasInvite" value={hasInvite ? "1" : "0"} />
      <TextField
        id="displayName"
        name="displayName"
        label="Your first name (optional)"
        hint="Shown to people in your groups. Leave it blank to appear as “Guest”."
        autoComplete="given-name"
        maxLength={80}
        error={errors.displayName}
      />
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold text-ink">Before you start</legend>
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
        <SubmitButton pendingLabel="Setting up your demo…">Start exploring</SubmitButton>
      </div>
    </ActionForm>
  );
}
