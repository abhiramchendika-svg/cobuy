import { PARTNER_CATEGORIES, VERIFICATION_STATUS } from "@/lib/partners";
import { formatCalendarDate } from "@/lib/dates";
import type { Partner } from "@/server/partners";

/** Every directory record shows its checks and any payment relationship, in the same order. */
export function PartnerDetails({ p }: { p: Partner }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm text-ink sm:grid-cols-[auto_1fr]">
      <dt className="font-medium text-ink-muted">Type</dt>
      <dd>{PARTNER_CATEGORIES[p.category]}</dd>
      <dt className="font-medium text-ink-muted">Serves</dt>
      <dd>
        {p.serviceArea} ({p.stateCode})
      </dd>
      <dt className="font-medium text-ink-muted">Our check</dt>
      <dd>
        {VERIFICATION_STATUS[p.verificationStatus]}, last checked {formatCalendarDate(p.lastCheckedOn)}
        {p.verificationNote ? `. ${p.verificationNote}` : ""}
      </dd>
      {p.registrationIds && (
        <>
          <dt className="font-medium text-ink-muted">Registration</dt>
          <dd className="break-words">{p.registrationIds}</dd>
        </>
      )}
      <dt className="font-medium text-ink-muted">Payments</dt>
      <dd>{p.compensationDisclosure}</dd>
    </dl>
  );
}
