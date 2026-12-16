import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getDeed, type DeedRecord } from "@/server/deed";
import { formatShare } from "@/lib/ledger";
import { formatCalendarDate, formatDateTimeIST, todayIST } from "@/lib/dates";
import { DeedForm } from "./DeedForm";
import { ConfirmDeedForm } from "./ConfirmDeedForm";

export const metadata: Metadata = { title: "Deed shares" };

function Shares({ r }: { r: DeedRecord }) {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-base text-ink">
      {r.shares.map((s) => (
        <li key={s.userId}>
          {s.name}: {formatShare(s.share)}
        </li>
      ))}
      {r.hasOutsideOwners && <li>The rest: people outside this group, as named in the deed</li>}
    </ul>
  );
}

export default async function DeedPage({ params, searchParams }: PageProps<"/groups/[groupId]/deed">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const view = await getDeed(user.id, group.id);
  if (!view) notFound();
  const cur = view.current;
  const notice = sp.saved ? "Deed shares saved. Ask the others to check them against the deed." : sp.confirmed ? "You confirmed the deed shares." : sp.withdrew ? "You withdrew your confirmation." : null;
  // Members now, plus anyone on the current record who has since left.
  const people = [...view.activeMembers];
  for (const s of cur?.shares ?? []) if (!people.some((p) => p.userId === s.userId)) people.push({ userId: s.userId, name: `${s.name} (left the group)` });
  const fractionText = (n: bigint, d: bigint) => `${n}/${d}`;

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/deed" />
      <PageHeader
        title="Deed shares"
        lead="Who owns what share of the home, copied from your registered sale deed. Only the deed decides this: spending in the ledger never changes it, and this app never works it out for you."
      />
      {notice && (
        <Notice tone="ok" live>
          {notice}
        </Notice>
      )}
      {!cur ? (
        <Notice tone="info" title="Nothing recorded yet">
          After the sale deed is registered, one of you enters the shares exactly as the deed states them, and the others
          confirm. Before then, discuss shares in Co-ownership and with your lawyer, so the deed states them clearly.
        </Notice>
      ) : (
        <Card>
          <h2 className="text-lg font-semibold text-ink">As recorded from the deed</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Deed {cur.deedReference}, registered {formatCalendarDate(cur.registeredOn)}. Entered by {cur.enteredByName} on {formatDateTimeIST(cur.enteredAt)}.
          </p>
          <div className="mt-3">
            <Shares r={cur} />
          </div>
          {cur.note && <p className="mt-2 text-sm text-ink-muted">Note: {cur.note}</p>}
          <h3 className="mt-4 text-base font-semibold text-ink">Checked against the deed by</h3>
          <p className="mt-1 text-base text-ink">{cur.confirmations.map((c) => c.name).join(", ") || "Nobody yet"}</p>
          {view.waitingFor.length > 0 ? (
            <p className="mt-1 text-sm text-ink-muted">Waiting for {view.waitingFor.map((w) => w.name).join(", ")}.</p>
          ) : (
            <p className="mt-1 text-sm font-semibold text-ok-ink">Everyone in the group has confirmed these match the deed.</p>
          )}
          <div className="mt-3">
            <ConfirmDeedForm groupId={group.id} recordId={cur.id} confirmed={view.youConfirmed} />
          </div>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold text-ink">{cur ? "Correct the deed shares" : "Record the deed shares"}</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          {cur
            ? "If something was copied wrongly, or a new deed changes the shares, record it again. The earlier record is kept and everyone confirms again."
            : "Have the registered deed in front of you."}
        </p>
        <DeedForm
          groupId={group.id}
          idempotencyKey={randomBytes(18).toString("base64url")}
          replacesId={cur?.id ?? null}
          people={people}
          today={todayIST()}
          d={{
            deedReference: cur?.deedReference ?? "",
            registeredOn: cur?.registeredOn ?? "",
            outsideOwners: cur?.hasOutsideOwners ?? false,
            note: "",
            shares: Object.fromEntries((cur?.shares ?? []).map((s) => [s.userId, fractionText(s.share.n, s.share.d)])),
          }}
        />
      </Card>

      {view.previous.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold text-ink">Earlier records</h2>
          <ol className="mt-2 flex flex-col gap-4">
            {view.previous.map((r) => (
              <li key={r.id}>
                <p className="text-sm text-ink-muted">
                  Deed {r.deedReference}, registered {formatCalendarDate(r.registeredOn)}. Entered by {r.enteredByName} on {formatDateTimeIST(r.enteredAt)}; replaced later.
                </p>
                <Shares r={r} />
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
