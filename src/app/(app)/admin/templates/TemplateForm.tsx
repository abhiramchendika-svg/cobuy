"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { saveTemplateAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TEMPLATE_STATUS_OPTIONS } from "@/lib/templates";

export type TemplateDefaults = {
  id: string;
  title: string;
  purpose: string;
  stateCode: string;
  version: string;
  documentUrl: string;
  reviewerName: string;
  reviewerEnrolment: string;
  reviewedOn: string;
  status: string;
  notes: string;
};

export function TemplateForm({ d, today, submitLabel }: { d: TemplateDefaults; today: string; submitLabel: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveTemplateAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const p = (f: string) => `${d.id || "new"}-${f}`;
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="id" value={d.id} />
      <TextField id={p("title")} name="title" label="Title" maxLength={160} defaultValue={d.title} error={e.title} />
      <TextField id={p("purpose")} name="purpose" label="What it is for" maxLength={500} defaultValue={d.purpose} error={e.purpose} />
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <TextField id={p("stateCode")} name="stateCode" label="State code" hint="Like TG." maxLength={2} defaultValue={d.stateCode} error={e.stateCode} />
        <TextField id={p("version")} name="version" label="Version" hint="Like 1.0." maxLength={20} defaultValue={d.version} error={e.version} />
      </div>
      <TextField id={p("documentUrl")} name="documentUrl" type="url" label="Reviewed document (https address)" maxLength={500} defaultValue={d.documentUrl} error={e.documentUrl} />
      <TextField id={p("reviewerName")} name="reviewerName" label="Reviewing lawyer" maxLength={120} defaultValue={d.reviewerName} error={e.reviewerName} />
      <TextField
        id={p("reviewerEnrolment")}
        name="reviewerEnrolment"
        label="Lawyer’s Bar Council enrolment number"
        maxLength={80}
        defaultValue={d.reviewerEnrolment}
        error={e.reviewerEnrolment}
      />
      <TextField id={p("reviewedOn")} name="reviewedOn" type="date" label="Review date" max={today} defaultValue={d.reviewedOn} error={e.reviewedOn} />
      <SelectField id={p("status")} name="status" label="Status" defaultValue={d.status} hint="Templates approved by a lawyer reach members only when the legal templates flag is on.">
        {TEMPLATE_STATUS_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      {e.status && <p className="-mt-3 text-sm font-medium text-danger">{e.status}</p>}
      <TextField id={p("notes")} name="notes" label="Staff notes (optional)" maxLength={1000} defaultValue={d.notes} error={e.notes} />
      <div>
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
