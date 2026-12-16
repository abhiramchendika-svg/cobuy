import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { auditLedgerExport, getLedger } from "@/server/ledger";
import { requestId } from "@/server/request";
import { allow, LIMITS } from "@/server/rate-limit";
import { uuidSchema } from "@/lib/validation";
import { csvRow, LEDGER_CATEGORIES, paiseForCsv } from "@/lib/ledger";
import { formatDateTimeIST, todayIST } from "@/lib/dates";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The whole ledger as CSV: every version of every entry, so corrections and cancellations
 * are visible. Same membership checks as the pages (signed in, notices accepted, active
 * member, then row-level security). Exports are audited, without amounts.
 */
export async function GET(request: Request, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await requireUser();
  const { groupId } = await params;
  if (!uuidSchema.safeParse(groupId).success) notFound();
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;
  const range = { from: from && ISO_DATE.test(from) ? from : undefined, to: to && ISO_DATE.test(to) ? to : undefined };
  const view = await getLedger(user.id, groupId, range);
  if (!view) notFound();
  if (!(await allow(LIMITS.exportPerUser, user.id))) {
    return new Response("Too many downloads. Please try again later.", { status: 429, headers: { "Retry-After": "3600", "Cache-Control": "no-store" } });
  }
  await auditLedgerExport(user.id, groupId, "csv", await requestId());

  const name = (id: string | null) => {
    if (!id) return "";
    const p = view.people.get(id);
    return p ? (p.active ? p.name : `${p.name} (left the group)`) : "Former member";
  };
  const lines = [
    csvRow([
      "Entry", "Version", "Status", "Type", "Date", "Description", "Category", "Amount (INR)", "Paid by", "Received by",
      "Split", "Note", "Correction reason", "Recorded by", "Recorded at",
    ]),
  ];
  view.items.forEach((item, i) => {
    item.history.forEach((v, j) => {
      const status = v.isVoid ? "Cancelled" : j === item.history.length - 1 ? "In force" : "Replaced by a correction";
      lines.push(
        csvRow([
          i + 1,
          j + 1,
          status,
          v.kind === "expense" ? "Expense" : "Repayment",
          v.occurredOn,
          v.description,
          v.category ? LEDGER_CATEGORIES[v.category] : "",
          paiseForCsv(v.amountPaise),
          name(v.paidBy),
          name(v.paidTo),
          v.splits.filter((s) => s.sharePaise > 0n).map((s) => `${name(s.userId)}: ${paiseForCsv(s.sharePaise)}`).join("; "),
          v.note,
          v.correctionReason,
          name(v.createdBy),
          formatDateTimeIST(v.createdAt),
        ]),
      );
    });
  });
  // A byte-order mark so Excel reads the rupee sign and names correctly.
  const body = "﻿" + lines.join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ledger-${todayIST()}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
