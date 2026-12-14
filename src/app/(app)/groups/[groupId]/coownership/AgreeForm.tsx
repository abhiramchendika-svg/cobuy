"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { agreeTopicAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

/** "I agree with this wording", tied to the exact text shown, or withdrawing that agreement. */
export function AgreeForm({ groupId, topicKey, title, textHash, agreed }: { groupId: string; topicKey: string; title: string; textHash: string; agreed: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(agreeTopicAction, { status: "idle" });
  return (
    <ActionForm action={action} className="flex flex-col gap-2">
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="key" value={topicKey} />
      <input type="hidden" name="seenHash" value={textHash} />
      <input type="hidden" name="op" value={agreed ? "withdraw" : "agree"} />
      <div>
        <SubmitButton variant={agreed ? "secondary" : "primary"} pendingLabel="Saving…" className="min-h-11 px-4 text-sm">
          {agreed ? "Withdraw my agreement" : "I agree with this wording"}
          <span className="sr-only"> for {title}</span>
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
