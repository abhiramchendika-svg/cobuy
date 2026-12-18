"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { emailSchema, idempotencyKeySchema, uuidSchema } from "@/lib/validation";
import { parseRupeesToPaise } from "@/lib/money";
import { INTENDED_USE, OCCUPANCY, SHAREABLE_FIELD_KEYS, TIMELINE, type MemberProfile, type ShareableField } from "@/lib/profile";
import { CHECKLIST_KEYS, CHECKLIST_STATUS, type ChecklistStatus } from "@/lib/checklist";
import { requireUser, getCurrentUser } from "@/server/auth/session";
import { flags } from "@/server/flags";
import { hasRequiredConsents } from "@/server/consent";
import {
  acceptInvitation,
  createInvitation,
  InvitationError,
  previewInvitation,
  revokeInvitation,
  type InvitationPreview,
} from "@/server/invitations";
import { MemberRoleError, removeMember, setMemberRole } from "@/server/groups";
import { saveMyProfile } from "@/server/profiles";
import { updateChecklistItem } from "@/server/checklist";
import { allow, LIMITS } from "@/server/rate-limit";
import { requestId } from "@/server/request";
import type { FormState } from "./auth";

const loginLikeToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

function groupIdFrom(formData: FormData): string {
  const id = uuidSchema.safeParse(formData.get("groupId") ?? "");
  if (!id.success) redirect("/groups");
  return id.data;
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export type InviteState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> }
  | { status: "created"; link: string | null; emailed: boolean; email: string | null };

export async function createInvitationAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const user = await requireUser();
  const groupId = groupIdFrom(formData);
  // Emailed invitations need email sign-in; while it is off, every invitation is a shareable link.
  const rawEmail = flags().emailSignIn ? String(formData.get("email") ?? "").trim() : "";
  const email = rawEmail ? emailSchema.safeParse(rawEmail) : null;
  if (email && !email.success) {
    const message = email.error.issues[0]?.message ?? "Check the email address.";
    return { status: "error", message, fieldErrors: { email: message } };
  }
  const label = String(formData.get("label") ?? "").trim();
  if (label.length > 80 || /[<>]/.test(label)) {
    return { status: "error", message: "Keep the note under 80 characters, without < or >.", fieldErrors: { label: "Too long." } };
  }
  const key = idempotencyKeySchema.safeParse(formData.get("idempotencyKey") ?? "");
  if (!key.success) return { status: "error", message: "Something went wrong. Reload the page and try again." };
  if (!(await allow(LIMITS.invitePerUser, user.id))) {
    return { status: "error", message: "You’ve created a lot of invitations recently. Please try again later." };
  }
  try {
    const result = await createInvitation(user.id, groupId, {
      invitedEmail: email?.success ? email.data : null,
      label: label || null,
      idempotencyKey: key.data,
    });
    revalidatePath(`/groups/${groupId}/invite`);
    return { status: "created", link: result.link, emailed: result.emailed, email: email?.success ? email.data : null };
  } catch (err) {
    if (err instanceof InvitationError && err.code === "group_full") {
      return { status: "error", message: "Groups can have up to 6 people, including invitations that haven’t been answered yet." };
    }
    if (err instanceof InvitationError && err.code === "not_owner") {
      return { status: "error", message: "Only group owners can invite people." };
    }
    throw err;
  }
}

export async function revokeInvitationAction(formData: FormData) {
  const user = await requireUser();
  const groupId = groupIdFrom(formData);
  const invitationId = uuidSchema.safeParse(formData.get("invitationId") ?? "");
  if (invitationId.success) {
    try {
      await revokeInvitation(user.id, invitationId.data);
    } catch (err) {
      if (!(err instanceof InvitationError)) throw err;
    }
  }
  revalidatePath(`/groups/${groupId}/invite`);
  redirect(`/groups/${groupId}/invite?revoked=1`);
}

export type PreviewResult =
  | { status: "signed_out" }
  | { status: "needs_welcome" }
  | { status: "not_found" }
  | { status: "ok"; preview: Omit<InvitationPreview, "expiresAt"> & { expiresAt: string } };

export async function previewInvitationAction(token: string): Promise<PreviewResult> {
  const user = await getCurrentUser();
  if (!user) return { status: "signed_out" };
  if (!(await hasRequiredConsents(user.id))) return { status: "needs_welcome" };
  const parsed = loginLikeToken.safeParse(token);
  if (!parsed.success) return { status: "not_found" };
  const preview = await previewInvitation(user.id, parsed.data);
  if (!preview) return { status: "not_found" };
  return { status: "ok", preview: { ...preview, expiresAt: preview.expiresAt.toISOString() } };
}

export async function acceptInvitationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const token = loginLikeToken.safeParse(formData.get("token") ?? "");
  if (!token.success) return { status: "error", message: "This invitation link isn’t valid." };
  if (formData.get("consent") !== "on") {
    return { status: "error", message: "Please confirm you’ve read what joining means.", fieldErrors: { consent: "Required." } };
  }
  let groupId: string;
  try {
    groupId = await acceptInvitation(user.id, token.data);
  } catch (err) {
    if (err instanceof InvitationError) {
      const messages: Record<string, string> = {
        invalid: "This invitation has expired, was cancelled, or was already used. Ask the group owner for a new one.",
        wrong_account: "This invitation was sent to a different email address. Sign in with that address to accept it.",
        already_member: "You’re already in this group.",
        group_full: "This group already has 6 people.",
      };
      return { status: "error", message: messages[err.code] ?? "This invitation can’t be accepted." };
    }
    throw err;
  }
  redirect(`/groups/${groupId}?joined=1`);
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export async function memberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = groupIdFrom(formData);
  const memberId = uuidSchema.safeParse(formData.get("memberId") ?? "");
  const op = String(formData.get("op") ?? "");
  if (!memberId.success || !["make_owner", "make_member", "remove"].includes(op)) {
    return { status: "error", message: "Something went wrong. Reload the page and try again." };
  }
  if (op === "remove" && formData.get("confirm") !== "on") {
    return { status: "error", message: "Tick the box to confirm the removal.", fieldErrors: { confirm: "Required." } };
  }
  try {
    if (op === "remove") await removeMember(user.id, groupId, memberId.data);
    else await setMemberRole(user.id, groupId, memberId.data, op === "make_owner" ? "owner" : "member");
  } catch (err) {
    if (err instanceof MemberRoleError) {
      const messages: Record<string, string> = {
        not_owner: "Only owners can change roles or remove members.",
        last_owner: "A group needs at least one owner. Make someone else an owner first.",
        not_member: "That person is no longer in the group.",
        cannot_remove_owner: "Owners can’t be removed. They can step down to member first.",
        self: "To remove yourself, leave the group instead.",
      };
      return { status: "error", message: messages[err.code] };
    }
    throw err;
  }
  revalidatePath(`/groups/${groupId}/members`);
  redirect(`/groups/${groupId}/members?updated=1`);
}

// ---------------------------------------------------------------------------
// Member goals
// ---------------------------------------------------------------------------

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .transform((s) => (s === "" ? null : s));

const enumOrNull = <T extends Record<string, string>>(values: T) =>
  z
    .string()
    .transform((s) => (s === "" ? null : s))
    .refine((s) => s === null || s in values, "Choose an option from the list.")
    .transform((s) => s as keyof T | null);

const profileSchema = z.object({
  intendedUse: enumOrNull(INTENDED_USE),
  intendedUseNote: optionalText(200),
  targetLocality: optionalText(120),
  timeline: enumOrNull(TIMELINE),
  occupancyPlan: enumOrNull(OCCUPANCY),
  constraintsNote: optionalText(500),
  shareApproachNote: optionalText(500),
});

function moneyField(formData: FormData, name: string, errors: Record<string, string>): bigint | null {
  const raw = String(formData.get(name) ?? "").trim();
  if (raw === "") return null;
  const paise = parseRupeesToPaise(raw);
  if (paise === null) errors[name] = "Enter an amount in rupees, like 15,00,000.";
  return paise;
}

export async function saveProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = groupIdFrom(formData);
  const get = (k: string) => String(formData.get(k) ?? "");
  const parsed = profileSchema.safeParse({
    intendedUse: get("intendedUse"),
    intendedUseNote: get("intendedUseNote"),
    targetLocality: get("targetLocality"),
    timeline: get("timeline"),
    occupancyPlan: get("occupancyPlan"),
    constraintsNote: get("constraintsNote"),
    shareApproachNote: get("shareApproachNote"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  const contributionMin = moneyField(formData, "contributionMin", fieldErrors);
  const contributionMax = moneyField(formData, "contributionMax", fieldErrors);
  const monthlyMin = moneyField(formData, "monthlyMin", fieldErrors);
  const monthlyMax = moneyField(formData, "monthlyMax", fieldErrors);
  if (contributionMin !== null && contributionMax !== null && contributionMin > contributionMax) {
    fieldErrors.contributionMax = "The highest amount must be at least the lowest.";
  }
  if (monthlyMin !== null && monthlyMax !== null && monthlyMin > monthlyMax) {
    fieldErrors.monthlyMax = "The highest amount must be at least the lowest.";
  }
  if (!parsed.success || Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: "Please fix the highlighted fields. Nothing was saved.", fieldErrors };
  }
  const shared = formData
    .getAll("share")
    .map(String)
    .filter((f): f is ShareableField => (SHAREABLE_FIELD_KEYS as string[]).includes(f));
  const p: MemberProfile = {
    ...parsed.data,
    intendedUse: parsed.data.intendedUse as MemberProfile["intendedUse"],
    timeline: parsed.data.timeline as MemberProfile["timeline"],
    occupancyPlan: parsed.data.occupancyPlan as MemberProfile["occupancyPlan"],
    contributionMinPaise: contributionMin,
    contributionMaxPaise: contributionMax,
    monthlyMinPaise: monthlyMin,
    monthlyMaxPaise: monthlyMax,
    sharedFields: [...new Set(shared)],
  };
  await saveMyProfile(user.id, groupId, p, await requestId());
  revalidatePath(`/groups/${groupId}`);
  redirect(`/groups/${groupId}/goals?saved=1`);
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

export async function updateChecklistAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = groupIdFrom(formData);
  const key = String(formData.get("key") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!CHECKLIST_KEYS.has(key) || !(status in CHECKLIST_STATUS)) {
    return { status: "error", message: "Something went wrong. Reload the page and try again." };
  }
  if (note.length > 1000) {
    return { status: "error", message: "Keep notes under 1,000 characters.", fieldErrors: { note: "Too long." } };
  }
  await updateChecklistItem(user.id, groupId, { key, status: status as ChecklistStatus, note: note || null }, await requestId());
  revalidatePath(`/groups/${groupId}/checklist`);
  redirect(`/groups/${groupId}/checklist?saved=${encodeURIComponent(key)}#item-${key}`);
}
