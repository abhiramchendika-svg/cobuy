"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { acceptInvitationAction, previewInvitationAction, type PreviewResult } from "@/app/actions/workspace";
import type { FormState } from "@/app/actions/auth";
import { Checkbox } from "@/components/ui/Field";
import { ButtonLink, SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export const PENDING_INVITE_KEY = "cobuy.pendingInvite";

const STATUS_MESSAGES: Record<string, string> = {
  revoked: "This invitation was cancelled by the group owner.",
  used: "This invitation has already been used.",
  expired: "This invitation has expired.",
  unavailable: "This group is no longer available.",
  wrong_account: "This invitation was sent to a different email address. Sign out and sign in with that address to accept it.",
};

/**
 * The invitation token travels in the URL fragment, which never reaches servers or logs.
 * If the visitor isn't signed in yet, the token waits in this browser's local storage and
 * the groups page brings them back here after sign-in.
 */
export function JoinFlow({ notice }: { notice: readonly string[] }) {
  const [token, setToken] = useState<string | null>(null);
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [state, action] = useActionState<FormState, FormData>(acceptInvitationAction, { status: "idle" });

  useEffect(() => {
    const m = /(?:^|&)token=([A-Za-z0-9_-]{43})/.exec(window.location.hash.slice(1));
    const t = m?.[1] ?? localStorage.getItem(PENDING_INVITE_KEY) ?? "";
    if (m) history.replaceState(null, "", window.location.pathname);
    // Reading the fragment once on mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(t);
    if (!t) return;
    previewInvitationAction(t).then((r) => {
      if (r.status === "signed_out" || r.status === "needs_welcome") localStorage.setItem(PENDING_INVITE_KEY, t);
      else localStorage.removeItem(PENDING_INVITE_KEY);
      setResult(r);
    });
  }, []);

  if (token === "") {
    return (
      <Notice tone="danger" title="This link is incomplete">
        Open the invitation link again, or ask the group owner to send a new one.
      </Notice>
    );
  }
  if (!result) return <p className="text-ink-muted" role="status">Checking your invitation…</p>;

  if (result.status === "signed_out") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base leading-7 text-ink">
          You’ve been invited to a private planning group. Sign in or create an account with your email to see the invitation.
        </p>
        <div>
          <ButtonLink href="/sign-in">Sign in to continue</ButtonLink>
        </div>
        <p className="text-sm text-ink-muted">Use this same browser so we can bring you back to the invitation.</p>
      </div>
    );
  }
  if (result.status === "needs_welcome") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-base text-ink">Finish setting up your account first, then we’ll bring you back here.</p>
        <div>
          <ButtonLink href="/welcome">Finish setting up</ButtonLink>
        </div>
      </div>
    );
  }
  if (result.status === "not_found") {
    return <Notice tone="danger">We couldn’t find this invitation. Ask the group owner for a new link.</Notice>;
  }

  const p = result.preview;
  if (p.alreadyMember) {
    return (
      <Notice tone="info" title={`You’re already in ${p.groupName}`}>
        <Link href="/groups" className="underline underline-offset-4">
          Go to your groups
        </Link>
      </Notice>
    );
  }
  if (p.status !== "valid") {
    return <Notice tone="danger">{STATUS_MESSAGES[p.status] ?? "This invitation can’t be used."} Ask the group owner for a new one if you still want to join.</Notice>;
  }

  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-ink">{p.groupName}</h2>
        <p className="text-base text-ink-muted">
          {p.inviterName ?? "A group owner"} invited you · {p.city}, {p.stateName}
        </p>
      </div>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <div className="rounded-[var(--radius-control)] border border-line bg-canvas p-4">
        <h3 className="mb-2 text-base font-semibold text-ink">What joining means (draft)</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-6 text-ink">
          {notice.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      <input type="hidden" name="token" value={token ?? ""} />
      <Checkbox id="consent" name="consent" error={errors.consent}>
        I’ve read this and want to join {p.groupName}.
      </Checkbox>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pendingLabel="Joining…">Join group</SubmitButton>
        <Link href="/groups" className="text-base text-brand underline underline-offset-4">
          Not now
        </Link>
      </div>
    </ActionForm>
  );
}
