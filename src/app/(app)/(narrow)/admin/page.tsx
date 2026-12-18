import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireAdmin } from "@/server/admin";
import { flags } from "@/server/flags";

export const metadata: Metadata = { title: "Staff" };

export default async function AdminHome() {
  await requireAdmin();
  const f = flags();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Staff"
        lead="Platform records shared by every group. Every change is audited. There is no access to any group’s data from here."
      />
      <Card>
        <ul className="flex flex-col gap-3 text-base">
          <li>
            <Link href="/admin/partners" className="font-semibold text-brand underline underline-offset-4">
              Partner directory
            </Link>
            <p className="text-sm text-ink-muted">
              {f.partnerDirectoryPublic ? "Visible to members." : "Hidden from members until the directory flag is turned on."}
            </p>
          </li>
          <li>
            <Link href="/admin/lender-rules" className="font-semibold text-brand underline underline-offset-4">
              Lender rules
            </Link>
            <p className="text-sm text-ink-muted">Quoted, dated lender statements shown to every group.</p>
          </li>
          <li>
            <Link href="/admin/templates" className="font-semibold text-brand underline underline-offset-4">
              Legal templates
            </Link>
            <p className="text-sm text-ink-muted">
              {f.legalTemplates ? "Templates approved by a lawyer are visible to members." : "Register only. Members see none while the legal templates flag is off."}
            </p>
          </li>
        </ul>
      </Card>
    </div>
  );
}
