import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { PartnerDetails } from "@/components/PartnerDetails";
import { loadGroupPage } from "@/server/group-page";
import { canSeeDirectory, listDirectory, listMyHandoffs } from "@/server/partners";
import { flags } from "@/server/flags";
import { PARTNER_CATEGORIES, PARTNER_CATEGORY_KEYS } from "@/lib/partners";
import { formatDateTimeIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Professionals" };

export default async function ProfessionalsPage({ params, searchParams }: PageProps<"/groups/[groupId]/professionals">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [visible, partners, handoffs] = await Promise.all([
    canSeeDirectory(user.id),
    listDirectory(user.id, group.stateCode),
    listMyHandoffs(user.id, group.id),
  ]);
  const staffPreview = visible && !flags().partnerDirectoryPublic;

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/professionals" />
      <PageHeader
        title="Professionals"
        lead="When you’re ready to talk to a lender, lawyer or agent. You can always consult any professional you choose; a listing here is not a recommendation."
      />
      {sp.withdrawn === "1" && (
        <Notice tone="ok" live>
          Handoff withdrawn. Its summary page no longer works.
        </Notice>
      )}

      {!visible ? (
        <Card>
          <h2 className="text-lg font-semibold text-ink">The directory isn’t open yet</h2>
          <div className="mt-2 flex flex-col gap-2 text-base leading-7 text-ink">
            <p>We’re still checking professionals in {group.stateName} before listing anyone.</p>
            <p>In the meantime, choose your own. Before you rely on someone, you could check that:</p>
            <ul className="list-disc pl-5">
              <li>a lawyer is enrolled with the State Bar Council,</li>
              <li>an agent is registered with the state’s real estate regulatory authority (RERA), and</li>
              <li>a lender explains, in writing, who can apply together and what they would lend.</li>
            </ul>
            <p>
              Your{" "}
              <Link href={`/groups/${group.id}/checklist`} className="text-brand underline underline-offset-4">
                readiness checklist
              </Link>{" "}
              has topics to raise with them.
            </p>
          </div>
        </Card>
      ) : (
        <>
          {staffPreview && (
            <Notice tone="warn" title="Staff preview">
              Members can’t see this directory yet: it stays hidden until the approvals in the launch checklist are recorded.
            </Notice>
          )}
          <Notice tone="info">
            Listed alphabetically within each type.{" "}
            {flags().partnerReferralFees
              ? "Each listing shows any payment between us and the professional. Payments never change the order."
              : "Nobody pays to be listed or to appear higher."}{" "}
            We never send your details: you choose what to include and contact them yourself.
          </Notice>
          {partners.length === 0 && (
            <Card>
              <p className="text-base text-ink-muted">No professionals listed for {group.stateName} yet.</p>
            </Card>
          )}
          {PARTNER_CATEGORY_KEYS.map((cat) => {
            const list = partners.filter((p) => p.category === cat);
            if (!list.length) return null;
            return (
              <section key={cat} className="flex flex-col gap-3" aria-labelledby={`cat-${cat}`}>
                <h2 id={`cat-${cat}`} className="text-xl font-semibold text-ink">
                  {PARTNER_CATEGORIES[cat]}
                </h2>
                {list.map((p) => (
                  <Card key={p.id}>
                    <div className="flex flex-col gap-3">
                      <h3 className="text-lg font-semibold text-ink">
                        {p.name}
                        {p.isDemo && <span className="ml-2 rounded bg-warn-tint px-2 py-0.5 text-sm font-semibold text-warn-ink">Demo data</span>}
                      </h3>
                      <PartnerDetails p={p} />
                      <Link
                        href={`/groups/${group.id}/professionals/${p.id}`}
                        className="inline-flex min-h-11 items-center self-start text-base font-semibold text-brand underline underline-offset-4"
                      >
                        Get in touch<span className="sr-only"> with {p.name}</span>
                      </Link>
                    </div>
                  </Card>
                ))}
              </section>
            );
          })}
        </>
      )}

      {handoffs.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="my-handoffs">
          <h2 id="my-handoffs" className="text-xl font-semibold text-ink">
            Your handoffs
          </h2>
          <p className="text-sm text-ink-muted">Only you can see these.</p>
          <ul className="flex flex-col gap-2">
            {handoffs.map((h) => (
              <li key={h.id}>
                <Card>
                  <p className="text-base text-ink">
                    {h.withdrawnAt ? (
                      <>
                        {h.partnerName} · withdrawn
                      </>
                    ) : (
                      <Link href={`/groups/${group.id}/professionals/handoffs/${h.id}`} className="text-brand underline underline-offset-4">
                        {h.partnerName}
                      </Link>
                    )}
                  </p>
                  <p className="text-sm text-ink-muted">Consent given {formatDateTimeIST(h.consentedAt)}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
