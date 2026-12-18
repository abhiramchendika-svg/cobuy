"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { verifySignIn, type VerifyState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

/**
 * The token arrives in the URL fragment, which browsers never send to the server,
 * so it stays out of server logs and Referer headers. We clear it from the address
 * bar and post it only when the person presses the button.
 */
export function VerifyForm() {
  const [token, setToken] = useState<string | null>(null);
  const [state, action] = useActionState<VerifyState, FormData>(verifySignIn, { status: "idle" });

  useEffect(() => {
    const match = /(?:^|&)token=([A-Za-z0-9_-]+)/.exec(window.location.hash.slice(1));
    // Reading the fragment once on mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(match ? match[1] : "");
    if (match) history.replaceState(null, "", window.location.pathname);
  }, []);

  if (token === null) return <p className="text-ink-muted">Checking your link…</p>;

  if (token === "") {
    return (
      <Notice tone="danger" title="This link is incomplete">
        Open the link from your email again, or{" "}
        <Link href="/sign-in" className="underline underline-offset-4">
          request a new one
        </Link>
        .
      </Notice>
    );
  }

  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}{" "}
          <Link href="/sign-in" className="underline underline-offset-4">
            Request a new link
          </Link>
          .
        </Notice>
      )}
      <input type="hidden" name="token" value={token} />
      <div>
        <SubmitButton pendingLabel="Signing in…">Continue signing in</SubmitButton>
      </div>
    </ActionForm>
  );
}
