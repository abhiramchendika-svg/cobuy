"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { saveLenderPolicyAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { POLICY_SCOPE, POLICY_TOPICS } from "@/lib/lenders";

export function LenderRuleForm({ today }: { today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveLenderPolicyAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <TextField id="lenderName" name="lenderName" label="Lender" maxLength={80} error={e.lenderName} />
      <TextField id="product" name="product" label="Product the rule is about" maxLength={160} error={e.product} />
      <SelectField id="topic" name="topic" label="Topic" defaultValue="co_owners">
        {Object.entries(POLICY_TOPICS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="ruleText" className="text-base font-semibold text-ink">
          The rule, quoted exactly
        </label>
        <p id="ruleText-hint" className="text-sm text-ink-muted">
          Copy the lender’s own words. Don’t summarise or generalise.
        </p>
        <textarea
          id="ruleText"
          name="ruleText"
          rows={4}
          maxLength={800}
          aria-describedby={["ruleText-hint", e.ruleText ? "ruleText-error" : ""].filter(Boolean).join(" ")}
          aria-invalid={e.ruleText ? true : undefined}
          className={`rounded-[var(--radius-control)] border bg-paper px-3 py-2 text-base text-ink ${e.ruleText ? "border-danger" : "border-line-strong"}`}
        />
        {e.ruleText && (
          <p id="ruleText-error" className="text-sm font-medium text-danger">
            {e.ruleText}
          </p>
        )}
      </div>
      <TextField id="sourceTitle" name="sourceTitle" label="Source title" maxLength={200} error={e.sourceTitle} />
      <TextField id="sourceUrl" name="sourceUrl" type="url" label="Source address" hint="The lender’s own page, starting https://" maxLength={500} error={e.sourceUrl} />
      <TextField id="verifiedOn" name="verifiedOn" type="date" label="Date you checked it" max={today} defaultValue={today} error={e.verifiedOn} />
      <SelectField id="scope" name="scope" label="Type" defaultValue="published">
        {Object.entries(POLICY_SCOPE).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      <SelectField id="marketId" name="marketId" label="Market" defaultValue="">
        <option value="">Not limited to one city by the lender</option>
        <option value="in-tg-hyderabad">Hyderabad, Telangana only</option>
      </SelectField>
      <div>
        <SubmitButton pendingLabel="Saving…">Add lender rule</SubmitButton>
      </div>
    </ActionForm>
  );
}
