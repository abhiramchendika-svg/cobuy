import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { requireAdmin } from "@/server/admin";
import { listAllLenderPolicies } from "@/server/lenders";
import { setLenderPolicyStatusAction } from "@/app/actions/planning";
import { POLICY_TOPICS } from "@/lib/lenders";
import { formatCalendarDate, todayIST } from "@/lib/dates";
import { LenderRuleForm } from "./LenderRuleForm";

export const metadata: Metadata = { title: "Lender rules (staff)" };

export default async function AdminLenderRules({ searchParams }: PageProps<"/admin/lender-rules">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const policies = await listAllLenderPolicies(admin.id);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">
        <Link href="/admin" className="underline underline-offset-4">
          Staff
        </Link>
      </p>
      <PageHeader
        title="Lender rules"
        lead="Shown to every group, always with the lender, source and date. Retire a rule when it is out of date; re-check each one regularly."
      />
      {sp.saved === "1" && (
        <Notice tone="ok" live>
          Saved.
        </Notice>
      )}
      <ul className="flex flex-col gap-2">
        {policies.map((p) => (
          <li key={p.id}>
            <Card>
              <p className="text-base font-semibold text-ink">
                {p.lenderName} · {POLICY_TOPICS[p.topic]} {p.status === "retired" && <span className="text-ink-muted">(retired)</span>}
              </p>
              <p className="text-sm text-ink">“{p.ruleText}”</p>
              <p className="text-sm text-ink-muted">
                Checked {formatCalendarDate(p.verifiedOn)} ·{" "}
                <a href={p.sourceUrl} rel="noopener noreferrer" target="_blank" className="underline underline-offset-4">
                  source<span className="sr-only"> for {p.lenderName} (opens in a new tab)</span>
                </a>
              </p>
              <form action={setLenderPolicyStatusAction} className="mt-2">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="status" value={p.status === "active" ? "retired" : "active"} />
                <button type="submit" className="min-h-11 text-sm font-semibold text-brand underline underline-offset-4">
                  {p.status === "active" ? "Retire" : "Restore"}
                  <span className="sr-only">
                    {" "}
                    {p.lenderName} rule on {POLICY_TOPICS[p.topic].toLowerCase()}
                  </span>
                </button>
              </form>
            </Card>
          </li>
        ))}
      </ul>
      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">Add a lender rule</h2>
        <LenderRuleForm today={todayIST()} />
      </Card>
    </div>
  );
}
