"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { saveTopicAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TOPIC_STATUS } from "@/lib/coownership";

const control = "rounded-[var(--radius-control)] border bg-paper px-3 text-base text-ink";

export function TopicForm({
  groupId,
  topicKey,
  title,
  d,
  members,
}: {
  groupId: string;
  topicKey: string;
  title: string;
  d: { status: string; ownerId: string; notes: string; agreedText: string };
  members: { userId: string; name: string }[];
}) {
  const [state, action] = useActionState<FormState, FormData>(saveTopicAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const id = (f: string) => `${topicKey}-${f}`;
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="key" value={topicKey} />
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("status")} className="text-sm font-semibold text-ink">
            Status<span className="sr-only"> for {title}</span>
          </label>
          <select id={id("status")} name="status" defaultValue={d.status} className={`${control} min-h-11 border-line-strong`}>
            {Object.entries(TOPIC_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("owner")} className="text-sm font-semibold text-ink">
            Who’s moving this forward<span className="sr-only"> for {title}</span>
          </label>
          <select
            id={id("owner")}
            name="ownerId"
            defaultValue={d.ownerId}
            aria-invalid={e.ownerId ? true : undefined}
            className={`${control} min-h-11 ${e.ownerId ? "border-danger" : "border-line-strong"}`}
          >
            <option value="">Nobody yet</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>
          {e.ownerId && <p className="text-sm font-medium text-danger">{e.ownerId}</p>}
        </div>
      </div>
      <Area id={id("notes")} name="notes" label="Discussion notes" hint="Options you’ve considered, open questions, what each person thinks." title={title} defaultValue={d.notes} error={e.notes} />
      <Area
        id={id("agreed")}
        name="agreedText"
        label="What you’ve agreed, in your own words"
        hint="Changing this wording clears everyone’s agreement, so each person reads it again."
        title={title}
        defaultValue={d.agreedText}
        error={e.agreedText}
      />
      <div>
        <SubmitButton variant="secondary" pendingLabel="Saving…" className="min-h-11 px-4 text-sm">
          Save<span className="sr-only"> {title}</span>
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

function Area({
  id,
  name,
  label,
  hint,
  title,
  defaultValue,
  error,
}: {
  id: string;
  name: string;
  label: string;
  hint: string;
  title: string;
  defaultValue: string;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        <span className="sr-only"> for {title}</span>
      </label>
      <p id={`${id}-hint`} className="text-xs text-ink-muted">
        {hint}
      </p>
      <textarea
        id={id}
        name={name}
        rows={4}
        maxLength={2000}
        defaultValue={defaultValue}
        aria-describedby={[`${id}-hint`, error ? `${id}-error` : ""].filter(Boolean).join(" ")}
        aria-invalid={error ? true : undefined}
        className={`${control} py-2 ${error ? "border-danger" : "border-line-strong"}`}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
