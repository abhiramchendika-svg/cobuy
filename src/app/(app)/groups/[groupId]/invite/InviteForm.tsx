"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState, useState } from "react";
import { createInvitationAction, type InviteState } from "@/app/actions/workspace";
import { TextField } from "@/components/ui/Field";
import { Button, SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function InviteForm({
  groupId,
  idempotencyKey,
  allowEmail = true,
}: {
  groupId: string;
  idempotencyKey: string;
  allowEmail?: boolean;
}) {
  const [state, action] = useActionState<InviteState, FormData>(createInvitationAction, { status: "idle" });
  const [copied, setCopied] = useState(false);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  if (state.status === "created") {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="ok" title="Invitation created" live>
          {state.emailed
            ? `We emailed the link to ${state.email}. Only that address can use it.`
            : "Send this link to the person you’re inviting, using a channel you trust."}
        </Notice>
        {state.link ? (
          <>
            <label htmlFor="invite-link" className="text-base font-semibold text-ink">
              Invitation link (shown once)
            </label>
            <input
              id="invite-link"
              readOnly
              value={state.link}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong bg-canvas px-3 font-mono text-sm text-ink"
            />
            <p className="text-sm text-ink-muted">
              It works once and expires in 7 days. We don’t keep a copy, so if it’s lost, cancel it and create a new one.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(state.link!);
                  setCopied(true);
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </Button>
              <a href={`/groups/${groupId}/invite`} className="inline-flex min-h-11 items-center text-base text-brand underline underline-offset-4">
                Invite someone else
              </a>
            </div>
            <p aria-live="polite" className="sr-only">
              {copied ? "Link copied" : ""}
            </p>
          </>
        ) : (
          <Notice tone="info">
            This invitation was already created a moment ago. Use the link from then, or cancel it below and create a new one.
          </Notice>
        )}
      </div>
    );
  }

  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {allowEmail && (
        <TextField
          id="email"
          name="email"
          type="email"
          label="Their email address (optional)"
          hint="If you add it, we’ll email the link and only that address can accept. Leave it blank to share the link yourself."
          autoComplete="off"
          error={errors.email}
        />
      )}
      <TextField
        id="label"
        name="label"
        label="Note for yourself (optional)"
        hint="For example, “Ravi’s link”. Only group members see this."
        maxLength={80}
        error={errors.label}
      />
      <div>
        <SubmitButton pendingLabel="Creating…">Create invitation</SubmitButton>
      </div>
    </ActionForm>
  );
}
