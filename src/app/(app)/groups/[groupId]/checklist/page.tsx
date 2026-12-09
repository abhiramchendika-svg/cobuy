import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getChecklist } from "@/server/checklist";
import { CHECKLIST_STATUS } from "@/lib/checklist";
import { formatDateTimeIST } from "@/lib/dates";
import { ChecklistItemForm } from "./ChecklistItemForm";

export const metadata: Metadata = { title: "Readiness checklist" };

export default async function ChecklistPage({ params, searchParams }: PageProps<"/groups/[groupId]/checklist">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const items = await getChecklist(user.id, group.id);
  if (!items) notFound();
  const settled = items.filter((i) => i.status === "agreed" || i.status === "not_applicable").length;
  const sections = [...new Set(items.map((i) => i.section))];
  const savedTitle = items.find((i) => i.key === sp.saved)?.title;
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/checklist" />
      <PageHeader
        title="Readiness checklist"
        lead="Topics to talk through as a group before you speak to lenders and a lawyer. These are prompts, not advice."
      >
        <div className="mt-2 flex flex-col gap-1">
          <p className="text-sm font-medium text-ink" id="progress-label">
            {settled} of {items.length} settled
          </p>
          <progress
            value={settled}
            max={items.length}
            aria-labelledby="progress-label"
            className="h-2 w-full max-w-sm overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-brand"
          />
        </div>
      </PageHeader>
      {savedTitle && (
        <Notice tone="ok" live>
          Saved “{savedTitle}”.
        </Notice>
      )}
      {sections.map((section) => (
        <section key={section} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-ink">{section}</h2>
          {items
            .filter((i) => i.section === section)
            .map((i) => (
              <Card key={i.key}>
                <div id={`item-${i.key}`} className="flex flex-col gap-3 scroll-mt-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">{i.title}</h3>
                    <span className="text-sm text-ink-muted">{CHECKLIST_STATUS[i.status]}</span>
                  </div>
                  <p className="text-sm leading-6 text-ink-muted">{i.prompt}</p>
                  {i.updatedAt && (
                    <p className="text-xs text-ink-muted">
                      Last updated by {i.updatedByName ?? "a member"} · {formatDateTimeIST(i.updatedAt)}
                    </p>
                  )}
                  <ChecklistItemForm groupId={group.id} itemKey={i.key} title={i.title} status={i.status} note={i.note ?? ""} />
                </div>
              </Card>
            ))}
        </section>
      ))}
    </div>
  );
}
