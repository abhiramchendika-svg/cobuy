import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { requireAdmin } from "@/server/admin";
import { flags } from "@/server/flags";
import { listAllTemplates } from "@/server/templates";
import { formatCalendarDate, todayIST } from "@/lib/dates";
import { TemplateForm } from "./TemplateForm";

export const metadata: Metadata = { title: "Legal templates (staff)" };

const STATUS = { draft: "Draft", approved: "Approved", withdrawn: "Withdrawn" } as const;

export default async function AdminTemplates({ searchParams }: PageProps<"/admin/templates">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const templates = await listAllTemplates(admin.id);
  const today = todayIST();
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">
        <Link href="/admin" className="underline underline-offset-4">
          Staff
        </Link>
      </p>
      <PageHeader
        title="Legal templates"
        lead="A register of documents reviewed by a lawyer enrolled in that state. Never mark a template approved without the lawyer’s written sign-off."
      />
      {!flags().legalTemplates && (
        <Notice tone="warn">Members can’t see any template while the legal templates flag is off. They get the checklist and a lawyer brief instead.</Notice>
      )}
      {sp.saved === "1" && (
        <Notice tone="ok" live>
          Saved.
        </Notice>
      )}
      {templates.length === 0 ? (
        <Card>
          <p className="text-base text-ink-muted">No templates registered.</p>
        </Card>
      ) : (
        templates.map((t) => (
          <Card key={t.id}>
            <details>
              <summary className="cursor-pointer text-base font-semibold text-brand">
                {t.title} · v{t.version} · {t.stateCode} · {STATUS[t.status]}
              </summary>
              <p className="mt-2 text-sm text-ink-muted">
                {t.reviewerName ? `Reviewed by ${t.reviewerName} (${t.reviewerEnrolment})` : "Not reviewed"}
                {t.reviewedOn ? ` on ${formatCalendarDate(t.reviewedOn)}` : ""}
              </p>
              <div className="mt-3">
                <TemplateForm
                  today={today}
                  submitLabel="Save changes"
                  d={{
                    id: t.id,
                    title: t.title,
                    purpose: t.purpose,
                    stateCode: t.stateCode,
                    version: t.version,
                    documentUrl: t.documentUrl ?? "",
                    reviewerName: t.reviewerName ?? "",
                    reviewerEnrolment: t.reviewerEnrolment ?? "",
                    reviewedOn: t.reviewedOn ?? "",
                    status: t.status,
                    notes: t.notes ?? "",
                  }}
                />
              </div>
            </details>
          </Card>
        ))
      )}
      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">Register a template</h2>
        <TemplateForm
          today={today}
          submitLabel="Register template"
          d={{ id: "", title: "", purpose: "", stateCode: "TG", version: "1.0", documentUrl: "", reviewerName: "", reviewerEnrolment: "", reviewedOn: "", status: "draft", notes: "" }}
        />
      </Card>
    </div>
  );
}
