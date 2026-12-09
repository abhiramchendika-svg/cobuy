import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { ButtonLink } from "@/components/ui/Button";
import { requireAdmin } from "@/server/admin";
import { listAllPartners } from "@/server/partners";
import { PARTNER_CATEGORIES, VERIFICATION_STATUS } from "@/lib/partners";
import { formatCalendarDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Partner directory" };

export default async function AdminPartners({ searchParams }: PageProps<"/admin/partners">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const partners = await listAllPartners(admin.id);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">
        <Link href="/admin" className="underline underline-offset-4">
          Staff
        </Link>
      </p>
      <PageHeader title="Partner directory" lead="Add only professionals you have checked yourself. Never copy listings from other sites." />
      {sp.saved === "1" && (
        <Notice tone="ok" live>
          Saved.
        </Notice>
      )}
      <div>
        <ButtonLink href="/admin/partners/new">Add a partner</ButtonLink>
      </div>
      {partners.length === 0 ? (
        <Card>
          <p className="text-base text-ink-muted">No partners yet.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {partners.map((p) => (
            <li key={p.id}>
              <Card>
                <p className="text-base font-semibold">
                  <Link href={`/admin/partners/${p.id}`} className="text-brand underline underline-offset-4">
                    {p.name}
                  </Link>
                </p>
                <p className="text-sm text-ink-muted">
                  {PARTNER_CATEGORIES[p.category]} · {p.stateCode} · {p.status === "listed" ? "Listed" : "Hidden"} ·{" "}
                  {VERIFICATION_STATUS[p.verificationStatus]} ({formatCalendarDate(p.lastCheckedOn)}){p.isDemo ? " · Demo" : ""}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
