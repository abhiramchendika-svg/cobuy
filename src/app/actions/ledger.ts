"use server";

import { redirect } from "next/navigation";
import { idempotencyKeySchema, uuidSchema } from "@/lib/validation";
import { formatPaise, parseRupeesToPaise } from "@/lib/money";
import { todayIST } from "@/lib/dates";
import { LEDGER_CATEGORY_KEYS, parseShare, splitEqually, type Fraction, type LedgerCategory } from "@/lib/ledger";
import { requireUser } from "@/server/auth/session";
import { getGroup } from "@/server/groups";
import { cancelEntry, LedgerError, recordEntry } from "@/server/ledger";
import { confirmDeed, DeedError, recordDeed, withdrawDeedConfirmation } from "@/server/deed";
import { requestId } from "@/server/request";
import { allow, LIMITS } from "@/server/rate-limit";
import type { FormState } from "./auth";

/** Every action re-checks membership itself; the database checks it again. */
async function memberContext(formData: FormData) {
  const user = await requireUser();
  const id = uuidSchema.safeParse(formData.get("groupId") ?? "");
  if (!id.success) redirect("/groups");
  const group = await getGroup(user.id, id.data);
  if (!group) redirect("/groups");
  return { user, group };
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function plain(value: string, max: number): string | null {
  if (value.length > max) return `Use ${max} characters or fewer.`;
  if (/[<>]/.test(value)) return "Don’t use < or >.";
  return null;
}

function checkDate(value: string, errors: Record<string, string>, field: string, earliest = "2000-01-01") {
  if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) errors[field] = "Enter a date.";
  else if (value > todayIST()) errors[field] = "The date can’t be in the future.";
  else if (value < earliest) errors[field] = "Check the year.";
}

function key(formData: FormData) {
  const k = idempotencyKeySchema.safeParse(formData.get("idempotencyKey") ?? "");
  return k.success ? k.data : null;
}

/** Fields shared by expenses and repayments, plus the correction details when present. */
function common(formData: FormData, errors: Record<string, string>) {
  const occurredOn = text(formData, "occurredOn");
  checkDate(occurredOn, errors, "occurredOn");
  const amountPaise = parseRupeesToPaise(text(formData, "amount"));
  if (amountPaise === null || amountPaise <= 0n) errors.amount = "Enter an amount in rupees, like 2,500 or 2500.50.";
  const note = text(formData, "note");
  const noteErr = plain(note, 1000);
  if (noteErr) errors.note = noteErr;
  const correctsRaw = text(formData, "correctsEntryId");
  const corrects = correctsRaw ? uuidSchema.safeParse(correctsRaw) : null;
  const reason = text(formData, "reason");
  if (corrects) {
    if (!reason) errors.reason = "Say briefly what you’re correcting.";
    else {
      const r = plain(reason, 300);
      if (r) errors.reason = r;
    }
  }
  return {
    occurredOn,
    amountPaise,
    note: note || null,
    correctsEntryId: corrects?.success ? corrects.data : null,
    badCorrects: corrects !== null && !corrects.success,
    reason: corrects ? reason : null,
  };
}

function ledgerErrorState(err: unknown): FormState {
  if (err instanceof LedgerError) {
    const messages: Record<LedgerError["code"], string> = {
      already_corrected: "Someone corrected this entry since you opened it. Open it again to see the latest version.",
      cancelled: "This entry has been cancelled, so it can’t be changed.",
      not_found: "That entry isn’t in this group.",
      bad_person: "Choose people from this group, each once.",
      split_mismatch: "The split has to add up to the amount.",
      future_date: "The date can’t be in the future.",
    };
    return { status: "error", message: messages[err.code] };
  }
  throw err;
}

export async function recordExpenseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const idem = key(formData);
  if (!idem) return { status: "error", message: "Reload the page and try again." };
  const errors: Record<string, string> = {};
  const c = common(formData, errors);
  if (c.badCorrects) redirect(`/groups/${group.id}/ledger`);
  const description = text(formData, "description");
  if (!description) errors.description = "Say what it was for.";
  else {
    const d = plain(description, 160);
    if (d) errors.description = d;
  }
  const category = text(formData, "category");
  if (!(LEDGER_CATEGORY_KEYS as string[]).includes(category)) errors.category = "Choose a category.";
  const paidBy = uuidSchema.safeParse(text(formData, "paidBy"));
  if (!paidBy.success) errors.paidBy = "Choose who paid.";

  // People offered on the form, in order. The database checks they belong to the group.
  const people = formData.getAll("person").map(String).filter((p) => uuidSchema.safeParse(p).success);
  const method = text(formData, "splitMethod");
  let splits: { userId: string; sharePaise: bigint }[] = [];
  if (method === "equal") {
    const chosen = people.filter((p) => formData.get(`in_${p}`) === "on");
    if (chosen.length === 0) errors.split = "Choose at least one person to share it.";
    else if (c.amountPaise) splits = splitEqually(c.amountPaise, chosen);
  } else if (method === "exact") {
    let total = 0n;
    let bad = false;
    for (const p of people) {
      const raw = text(formData, `exact_${p}`);
      if (!raw) continue;
      const v = parseRupeesToPaise(raw);
      if (v === null) {
        errors[`exact_${p}`] = "Enter an amount in rupees.";
        bad = true;
        continue;
      }
      if (v > 0n) splits.push({ userId: p, sharePaise: v });
      total += v;
    }
    if (!bad && c.amountPaise !== null) {
      if (splits.length === 0) errors.split = "Enter who pays what.";
      else if (total !== c.amountPaise) errors.split = `The amounts add up to ${formatPaise(total)}, not ${formatPaise(c.amountPaise)}. Make them match.`;
    }
  } else errors.split = "Choose how to split it.";

  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  if (!(await allow(LIMITS.ledgerPerUser, user.id))) {
    return { status: "error", message: "You’ve made a lot of ledger changes recently. Please try again in a while." };
  }
  try {
    await recordEntry(user.id, group.id, {
      kind: "expense",
      correctsEntryId: c.correctsEntryId,
      reason: c.reason,
      occurredOn: c.occurredOn,
      category: category as LedgerCategory,
      description,
      note: c.note,
      amountPaise: c.amountPaise!,
      paidBy: paidBy.data!,
      paidTo: null,
      splits,
      idempotencyKey: idem,
    });
  } catch (err) {
    return ledgerErrorState(err);
  }
  redirect(`/groups/${group.id}/ledger?saved=${c.correctsEntryId ? "corrected" : "expense"}`);
}

export async function recordRepaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const idem = key(formData);
  if (!idem) return { status: "error", message: "Reload the page and try again." };
  const errors: Record<string, string> = {};
  const c = common(formData, errors);
  if (c.badCorrects) redirect(`/groups/${group.id}/ledger`);
  const paidBy = uuidSchema.safeParse(text(formData, "paidBy"));
  const paidTo = uuidSchema.safeParse(text(formData, "paidTo"));
  if (!paidBy.success) errors.paidBy = "Choose who paid.";
  if (!paidTo.success) errors.paidTo = "Choose who received it.";
  else if (paidBy.success && paidBy.data === paidTo.data) errors.paidTo = "Choose someone other than the person who paid.";
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  if (!(await allow(LIMITS.ledgerPerUser, user.id))) {
    return { status: "error", message: "You’ve made a lot of ledger changes recently. Please try again in a while." };
  }
  try {
    await recordEntry(user.id, group.id, {
      kind: "repayment",
      correctsEntryId: c.correctsEntryId,
      reason: c.reason,
      occurredOn: c.occurredOn,
      category: null,
      description: "Repayment",
      note: c.note,
      amountPaise: c.amountPaise!,
      paidBy: paidBy.data!,
      paidTo: paidTo.data!,
      splits: [],
      idempotencyKey: idem,
    });
  } catch (err) {
    return ledgerErrorState(err);
  }
  redirect(`/groups/${group.id}/ledger?saved=${c.correctsEntryId ? "corrected" : "repayment"}`);
}

export async function cancelEntryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const idem = key(formData);
  const entry = uuidSchema.safeParse(text(formData, "entryId"));
  if (!idem || !entry.success) return { status: "error", message: "Reload the page and try again." };
  const errors: Record<string, string> = {};
  const reason = text(formData, "reason");
  if (!reason) errors.cancelReason = "Say briefly why you’re cancelling it.";
  else {
    const r = plain(reason, 300);
    if (r) errors.cancelReason = r;
  }
  if (formData.get("confirm") !== "on") errors.confirm = "Tick to confirm.";
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  if (!(await allow(LIMITS.ledgerPerUser, user.id))) {
    return { status: "error", message: "You’ve made a lot of ledger changes recently. Please try again in a while." };
  }
  try {
    await cancelEntry(user.id, group.id, entry.data, reason, idem);
  } catch (err) {
    return ledgerErrorState(err);
  }
  redirect(`/groups/${group.id}/ledger?saved=cancelled`);
}

// ---------------------------------------------------------------------------
// Deed shares
// ---------------------------------------------------------------------------

export async function recordDeedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const idem = key(formData);
  if (!idem) return { status: "error", message: "Reload the page and try again." };
  const errors: Record<string, string> = {};
  const replacesRaw = text(formData, "replacesId");
  const replaces = replacesRaw ? uuidSchema.safeParse(replacesRaw) : null;
  if (replaces && !replaces.success) redirect(`/groups/${group.id}/deed`);
  const reference = text(formData, "deedReference");
  if (!reference) errors.deedReference = "Enter the document number and registration office from the deed.";
  else {
    const r = plain(reference, 120);
    if (r) errors.deedReference = r;
  }
  const registeredOn = text(formData, "registeredOn");
  checkDate(registeredOn, errors, "registeredOn", "1950-01-01");
  const note = text(formData, "note");
  const n = plain(note, 500);
  if (n) errors.note = n;
  const outside = formData.get("outsideOwners") === "on";
  const people = formData.getAll("person").map(String).filter((p) => uuidSchema.safeParse(p).success);
  const shares: { userId: string; share: Fraction }[] = [];
  for (const p of people) {
    const raw = text(formData, `share_${p}`);
    if (!raw) continue;
    const f = parseShare(raw);
    if (!f) errors[`share_${p}`] = "Write it as in the deed, like 1/2 or 50%.";
    else shares.push({ userId: p, share: f });
  }
  if (!Object.keys(errors).some((k) => k.startsWith("share_")) && shares.length === 0) errors.shares = "Enter at least one person’s share.";
  if (formData.get("checked") !== "on") errors.checked = "Tick to confirm you’ve checked these against the deed.";
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  if (!(await allow(LIMITS.deedPerUser, user.id))) {
    return { status: "error", message: "You’ve saved the deed shares a lot recently. Please try again in a while." };
  }
  try {
    await recordDeed(user.id, group.id, {
      replacesId: replaces?.success ? replaces.data : null,
      deedReference: reference,
      registeredOn,
      hasOutsideOwners: outside,
      note: note || null,
      shares,
      idempotencyKey: idem,
    });
  } catch (err) {
    if (err instanceof DeedError) {
      const messages: Record<DeedError["code"], string> = {
        stale: "Someone recorded the deed shares since you opened this page. Open it again to see the latest.",
        bad_person: "Choose people from this group, each once.",
        bad_total: outside
          ? "With other owners outside this group, the shares here must add up to less than the whole."
          : "The shares must add up to the whole property (for example 1/2 + 1/2). If the deed also names people outside this group, tick that box.",
        future_date: "The date can’t be in the future.",
        not_current: "This record has been replaced.",
      };
      return { status: "error", message: messages[err.code], fieldErrors: err.code === "bad_total" ? { shares: messages.bad_total } : undefined };
    }
    throw err;
  }
  redirect(`/groups/${group.id}/deed?saved=1`);
}

export async function confirmDeedAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const record = uuidSchema.safeParse(text(formData, "recordId"));
  if (!record.success) redirect(`/groups/${group.id}/deed`);
  if (formData.get("op") === "withdraw") {
    await withdrawDeedConfirmation(user.id, group.id, record.data, await requestId());
    redirect(`/groups/${group.id}/deed?withdrew=1`);
  }
  try {
    await confirmDeed(user.id, group.id, record.data, await requestId());
  } catch (err) {
    if (err instanceof DeedError) return { status: "error", message: "The deed shares changed since you opened this page. Check the new record before confirming." };
    throw err;
  }
  redirect(`/groups/${group.id}/deed?confirmed=1`);
}
