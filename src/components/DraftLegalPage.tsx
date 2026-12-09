import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/Card";

/** Placeholder legal text. Must be replaced by wording reviewed by counsel before any pilot invite. */
export function DraftLegalPage({ title, version, points }: { title: string; version: string; points: string[] }) {
  return (
    <article className="flex flex-col gap-5">
      <PageHeader title={title} lead={`Version ${version}`} />
      <Notice tone="warn" title="Draft for review">
        This text is a working draft and has not been reviewed by a lawyer. It will be replaced before anyone outside the
        project team is invited.
      </Notice>
      <ul className="flex list-disc flex-col gap-3 pl-5 text-base leading-7 text-ink">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </article>
  );
}
