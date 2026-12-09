"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import { useActionState, type ReactNode } from "react";
import { saveProfileAction } from "@/app/actions/workspace";
import type { FormState } from "@/app/actions/auth";
import { SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { INTENDED_USE, OCCUPANCY, SHAREABLE_FIELDS, TIMELINE, type ShareableField } from "@/lib/profile";

export interface GoalsDefaults {
  intendedUse: string;
  intendedUseNote: string;
  targetLocality: string;
  timeline: string;
  contributionMin: string;
  contributionMax: string;
  monthlyMin: string;
  monthlyMax: string;
  occupancyPlan: string;
  constraintsNote: string;
  shareApproachNote: string;
  shared: ShareableField[];
}

/** One question with its own sharing switch, so the privacy choice sits next to the data. */
function Question({ field, shared, children }: { field: ShareableField; shared: boolean; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{SHAREABLE_FIELDS[field]}</legend>
      {children}
      <div className="flex items-center gap-3 rounded-[var(--radius-control)] bg-canvas px-3 py-2">
        <input
          id={`share-${field}`}
          type="checkbox"
          name="share"
          value={field}
          defaultChecked={shared}
          className="size-5 shrink-0 accent-[var(--color-brand)]"
        />
        <label htmlFor={`share-${field}`} className="text-sm text-ink">
          Share “{SHAREABLE_FIELDS[field]}” with the group
          <span className="block text-ink-muted">Off means only you can see it.</span>
        </label>
      </div>
    </fieldset>
  );
}

function Options({ values }: { values: Record<string, string> }) {
  return (
    <>
      <option value="">Prefer not to say</option>
      {Object.entries(values).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </>
  );
}

export function GoalsForm({ groupId, d }: { groupId: string; d: GoalsDefaults }) {
  const [state, action] = useActionState<FormState, FormData>(saveProfileAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const shared = (f: ShareableField) => d.shared.includes(f);
  const money = { inputMode: "decimal" as const, autoComplete: "off", placeholder: "e.g. 15,00,000" };
  return (
    <ActionForm action={action} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />

      <Question field="intended_use" shared={shared("intended_use")}>
        <SelectField id="intendedUse" name="intendedUse" label="What would the home be for?" defaultValue={d.intendedUse}>
          <Options values={INTENDED_USE} />
        </SelectField>
        <TextField id="intendedUseNote" name="intendedUseNote" label="Anything to add? (optional)" maxLength={200} defaultValue={d.intendedUseNote} error={e.intendedUseNote} />
      </Question>

      <Question field="target_locality" shared={shared("target_locality")}>
        <TextField
          id="targetLocality"
          name="targetLocality"
          label="Where would you like to buy?"
          hint="Localities or areas, for example “Kondapur or Miyapur”."
          maxLength={120}
          defaultValue={d.targetLocality}
          error={e.targetLocality}
        />
      </Question>

      <Question field="timeline" shared={shared("timeline")}>
        <SelectField id="timeline" name="timeline" label="When would you like to buy?" defaultValue={d.timeline}>
          <Options values={TIMELINE} />
        </SelectField>
      </Question>

      <Question field="contribution_range" shared={shared("contribution_range")}>
        <p className="text-base font-semibold text-ink">Upfront amount you could put in</p>
        <p className="-mt-2 text-sm text-ink-muted">A rough range in rupees is enough. Toward the down payment, stamp duty and registration.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="contributionMin" name="contributionMin" label="From (₹)" defaultValue={d.contributionMin} error={e.contributionMin} {...money} />
          <TextField id="contributionMax" name="contributionMax" label="Up to (₹)" defaultValue={d.contributionMax} error={e.contributionMax} {...money} />
        </div>
      </Question>

      <Question field="monthly_range" shared={shared("monthly_range")}>
        <p className="text-base font-semibold text-ink">Monthly amount you could put in</p>
        <p className="-mt-2 text-sm text-ink-muted">Toward EMIs, maintenance and other recurring costs.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="monthlyMin" name="monthlyMin" label="From (₹ a month)" defaultValue={d.monthlyMin} error={e.monthlyMin} {...money} />
          <TextField id="monthlyMax" name="monthlyMax" label="Up to (₹ a month)" defaultValue={d.monthlyMax} error={e.monthlyMax} {...money} />
        </div>
      </Question>

      <Question field="occupancy_plan" shared={shared("occupancy_plan")}>
        <SelectField id="occupancyPlan" name="occupancyPlan" label="Would you live there?" defaultValue={d.occupancyPlan}>
          <Options values={OCCUPANCY} />
        </SelectField>
      </Question>

      <Question field="constraints_note" shared={shared("constraints_note")}>
        <TextField
          id="constraintsNote"
          name="constraintsNote"
          label="Practical constraints (optional)"
          hint="For example commute, schools, or a date you need to move by."
          maxLength={500}
          defaultValue={d.constraintsNote}
          error={e.constraintsNote}
        />
      </Question>

      <Question field="share_approach_note" shared={shared("share_approach_note")}>
        <TextField
          id="shareApproachNote"
          name="shareApproachNote"
          label="Your thoughts on how ownership could be split (optional)"
          hint="A starting point for discussion only. Legal ownership is set by your registered sale deed."
          maxLength={500}
          defaultValue={d.shareApproachNote}
          error={e.shareApproachNote}
        />
      </Question>

      <div>
        <SubmitButton pendingLabel="Saving…">Save my goals</SubmitButton>
      </div>
    </ActionForm>
  );
}
