"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { saveScenarioAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { PROVENANCE, SCENARIO_INPUTS, type InputDef, type Provenance, type ScenarioInputKey } from "@/lib/scenario";

export type ScenarioDefaults = {
  name: string;
  inputs: Record<ScenarioInputKey, { value: string; provenance: Provenance; note: string }>;
};

const GROUPS: { key: InputDef["group"]; title: string; lead: string }[] = [
  { key: "loan", title: "The purchase and loan", lead: "Needed to work out the loan and monthly instalment." },
  { key: "upfront", title: "Other upfront costs", lead: "Optional. Paid on top of the down payment." },
  { key: "monthly", title: "Regular costs", lead: "Optional. Paid every month or year on top of the EMI." },
];

export function ScenarioForm({ groupId, scenarioId, d }: { groupId: string; scenarioId: string; d: ScenarioDefaults }) {
  const [state, action] = useActionState<FormState, FormData>(saveScenarioAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-6" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="scenarioId" value={scenarioId} />
      <TextField id="name" name="name" label="Scenario name" maxLength={80} defaultValue={d.name} error={e.name} />

      {GROUPS.map((g) => (
        <fieldset key={g.key} className="flex min-w-0 flex-col gap-5 border-t border-line pt-5">
          <legend className="float-left mb-1 w-full text-lg font-semibold text-ink">{g.title}</legend>
          <p className="clear-left -mt-3 text-sm text-ink-muted">{g.lead}</p>
          {SCENARIO_INPUTS.filter((i) => i.group === g.key).map((def) => (
            <InputRow key={def.key} def={def} d={d.inputs[def.key]} errors={e} />
          ))}
        </fieldset>
      ))}

      <div>
        <SubmitButton pendingLabel="Saving…">Save and recalculate</SubmitButton>
      </div>
    </ActionForm>
  );
}

function InputRow({
  def,
  d,
  errors,
}: {
  def: InputDef;
  d: { value: string; provenance: Provenance; note: string };
  errors: Record<string, string>;
}) {
  const noteError = errors[`${def.key}__note`];
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-control)] bg-canvas p-3">
      <TextField
        id={def.key}
        name={def.key}
        label={`${def.label}${def.required ? "" : " (optional)"}`}
        hint={def.hint}
        defaultValue={d.value}
        inputMode="decimal"
        autoComplete="off"
        error={errors[def.key]}
      />
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${def.key}__provenance`} className="text-sm font-semibold text-ink">
            Where this figure comes from<span className="sr-only"> ({def.label})</span>
          </label>
          <select
            id={`${def.key}__provenance`}
            name={`${def.key}__provenance`}
            defaultValue={d.provenance}
            className="min-h-11 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-paper px-3 text-base text-ink"
          >
            {Object.entries(PROVENANCE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${def.key}__note`} className="text-sm font-semibold text-ink">
            Source or note (optional)<span className="sr-only"> for {def.label}</span>
          </label>
          <input
            id={`${def.key}__note`}
            name={`${def.key}__note`}
            defaultValue={d.note}
            maxLength={300}
            aria-invalid={noteError ? true : undefined}
            aria-describedby={noteError ? `${def.key}__note-error` : undefined}
            className={`min-h-11 rounded-[var(--radius-control)] border bg-paper px-3 text-base text-ink ${noteError ? "border-danger" : "border-line-strong"}`}
          />
          {noteError && (
            <p id={`${def.key}__note-error`} className="text-sm font-medium text-danger">
              {noteError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
