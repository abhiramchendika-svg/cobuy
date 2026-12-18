"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { savePartnerAction } from "@/app/actions/planning";
import type { FormState } from "@/app/actions/auth";
import { Checkbox, SelectField, TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { PARTNER_CATEGORIES, VERIFICATION_STATUS } from "@/lib/partners";

export type PartnerDefaults = {
  id: string;
  category: string;
  name: string;
  serviceArea: string;
  stateCode: string;
  verificationStatus: string;
  verificationNote: string;
  lastCheckedOn: string;
  registrationIds: string;
  compensationDisclosure: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  isDemo: boolean;
  status: string;
};

export function PartnerForm({
  d,
  feesAllowed,
  demoAllowed,
  fixedDisclosure,
  today,
}: {
  d: PartnerDefaults;
  feesAllowed: boolean;
  demoAllowed: boolean;
  fixedDisclosure: string;
  today: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(savePartnerAction, { status: "idle" });
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <ActionForm action={action} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && (
        <Notice tone="danger" live>
          {state.message}
        </Notice>
      )}
      <input type="hidden" name="id" value={d.id} />
      <SelectField id="category" name="category" label="Type" defaultValue={d.category}>
        {Object.entries(PARTNER_CATEGORIES).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      <TextField id="name" name="name" label="Name" maxLength={120} defaultValue={d.name} error={e.name} />
      <TextField id="serviceArea" name="serviceArea" label="Service area" hint="For example “Hyderabad and Rangareddy”." maxLength={200} defaultValue={d.serviceArea} error={e.serviceArea} />
      <TextField id="stateCode" name="stateCode" label="State code" hint="Two letters, like TG." maxLength={2} defaultValue={d.stateCode} error={e.stateCode} />
      <TextField
        id="registrationIds"
        name="registrationIds"
        label="Registration numbers (optional)"
        hint="Bar Council enrolment, RERA agent registration, RBI or NHB registration."
        maxLength={200}
        defaultValue={d.registrationIds}
        error={e.registrationIds}
      />
      <SelectField id="verificationStatus" name="verificationStatus" label="Our check" defaultValue={d.verificationStatus}>
        {Object.entries(VERIFICATION_STATUS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      <TextField
        id="verificationNote"
        name="verificationNote"
        label="What was checked (optional)"
        maxLength={300}
        defaultValue={d.verificationNote}
        error={e.verificationNote}
      />
      <TextField id="lastCheckedOn" name="lastCheckedOn" type="date" label="Last checked on" max={today} defaultValue={d.lastCheckedOn} error={e.lastCheckedOn} />
      {feesAllowed ? (
        <TextField
          id="compensationDisclosure"
          name="compensationDisclosure"
          label="Payment or referral relationship"
          hint="Shown to members exactly as written."
          maxLength={300}
          defaultValue={d.compensationDisclosure}
          error={e.compensationDisclosure}
        />
      ) : (
        <p className="text-sm text-ink-muted">Payment disclosure is fixed while referral fees are off: “{fixedDisclosure}”</p>
      )}
      <TextField id="contactEmail" name="contactEmail" type="email" label="Email (optional)" maxLength={254} defaultValue={d.contactEmail} error={e.contactEmail} />
      <TextField id="contactPhone" name="contactPhone" type="tel" label="Phone (optional)" maxLength={20} defaultValue={d.contactPhone} error={e.contactPhone} />
      <TextField id="website" name="website" type="url" label="Website (optional)" maxLength={300} defaultValue={d.website} error={e.website} />
      <SelectField id="status" name="status" label="Listing" defaultValue={d.status}>
        <option value="hidden">Hidden</option>
        <option value="listed">Listed</option>
      </SelectField>
      {demoAllowed && (
        <Checkbox id="isDemo" name="isDemo" value="yes" defaultChecked={d.isDemo}>
          Demo record (labelled “Demo data” to members)
        </Checkbox>
      )}
      <div>
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </div>
    </ActionForm>
  );
}
