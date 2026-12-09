"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { uuidSchema } from "@/lib/validation";
import { parseRupeesToPaise } from "@/lib/money";
import { parseRatePercent, parseTenureYears, PROVENANCE_KEYS, SCENARIO_INPUTS, type Provenance } from "@/lib/scenario";
import { CONFIRMATION_HOW, POLICY_SCOPE, POLICY_TOPICS, type ConfirmationHow, type PolicyScope, type PolicyTopic } from "@/lib/lenders";
import { PARTNER_CATEGORY_KEYS, VERIFICATION_STATUS, type PartnerCategory, type VerificationStatus } from "@/lib/partners";
import { SHAREABLE_FIELD_KEYS, type ShareableField } from "@/lib/profile";
import { todayIST } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { requireAdmin } from "@/server/admin";
import { getGroup } from "@/server/groups";
import { archiveScenario, createScenario, saveScenario, ScenarioError, type InputUpdate } from "@/server/scenarios";
import { addConfirmation, saveLenderPolicy, setLenderPolicyStatus, withdrawConfirmation } from "@/server/lenders";
import { createHandoff, HandoffError, savePartner, withdrawHandoff } from "@/server/partners";
import { allow, LIMITS } from "@/server/rate-limit";
import { requestId } from "@/server/request";
import type { FormState } from "./auth";

/** Every group action re-checks membership itself; page checks are never relied on. */
async function memberContext(formData: FormData) {
  const user = await requireUser();
  const id = uuidSchema.safeParse(formData.get("groupId") ?? "");
  if (!id.success) redirect("/groups");
  const group = await getGroup(user.id, id.data);
  if (!group) redirect("/groups");
  return { user, group };
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

function plain(value: string, max: number, label: string, required = true): string | null | { error: string } {
  if (!value) return required ? { error: `Enter ${label}.` } : null;
  if (value.length > max) return { error: `Use ${max} characters or fewer.` };
  if (/[<>]/.test(value)) return { error: "Don’t use < or >." };
  return value;
}

const isError = (v: unknown): v is { error: string } => typeof v === "object" && v !== null && "error" in v;

function pastDate(value: string): string | { error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { error: "Enter a date." };
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return { error: "Enter a real date." };
  if (value > todayIST()) return { error: "The date can’t be in the future." };
  if (value < "2000-01-01") return { error: "Enter a date after 2000." };
  return value;
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const scenarioName = z
  .string()
  .trim()
  .min(1, "Give the scenario a name.")
  .max(80, "Use 80 characters or fewer.")
  .refine((s) => !/[<>]/.test(s), "Don’t use < or >.");

export async function createScenarioAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const name = scenarioName.safeParse(formData.get("name") ?? "");
  if (!name.success) {
    const message = name.error.issues[0]?.message ?? "Check the name.";
    return { status: "error", message, fieldErrors: { name: message } };
  }
  if (!(await allow(LIMITS.scenarioPerUser, user.id))) {
    return { status: "error", message: "You’ve created a lot of scenarios recently. Please try again later." };
  }
  let id: string;
  try {
    id = await createScenario(user.id, group.id, name.data, await requestId());
  } catch (err) {
    if (err instanceof ScenarioError && err.code === "limit") {
      return { status: "error", message: "A group can have up to 20 scenarios. Archive one you no longer need first." };
    }
    throw err;
  }
  redirect(`/groups/${group.id}/plan/${id}`);
}

export async function saveScenarioAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const scenarioId = uuidSchema.safeParse(formData.get("scenarioId") ?? "");
  if (!scenarioId.success) redirect(`/groups/${group.id}/plan`);
  const errors: Record<string, string> = {};
  const name = scenarioName.safeParse(formData.get("name") ?? "");
  if (!name.success) errors.name = name.error.issues[0]?.message ?? "Check the name.";

  const inputs: InputUpdate[] = [];
  for (const def of SCENARIO_INPUTS) {
    const raw = text(formData, def.key);
    const provenanceRaw = text(formData, `${def.key}__provenance`);
    const provenance: Provenance = (PROVENANCE_KEYS as string[]).includes(provenanceRaw) ? (provenanceRaw as Provenance) : "estimate";
    const note = text(formData, `${def.key}__note`);
    if (note.length > 300 || /[<>]/.test(note)) {
      errors[`${def.key}__note`] = "Keep the note under 300 characters, without < or >.";
      continue;
    }
    if (!raw) {
      inputs.push({ key: def.key, value: null, provenance, sourceNote: null });
      continue;
    }
    let value: string | null = null;
    if (def.unit === "rupees") {
      const paise = parseRupeesToPaise(raw);
      if (paise === null || paise % 100n !== 0n) errors[def.key] = "Enter whole rupees, like 75,00,000.";
      else value = paise.toString();
    } else if (def.unit === "percent") {
      value = parseRatePercent(raw);
      if (value === null) errors[def.key] = "Enter a rate between 0 and 30, like 8.5.";
    } else {
      const months = parseTenureYears(raw);
      if (months === null) errors[def.key] = "Enter whole years between 1 and 40.";
      else value = String(months);
    }
    if (provenance === "lender_confirmed" && !note) {
      errors[`${def.key}__note`] = "Say which lender confirmed this, and when.";
    }
    inputs.push({ key: def.key, value, provenance, sourceNote: note || null });
  }
  if (Object.keys(errors).length) {
    return { status: "error", message: "Some figures need another look. Nothing was saved.", fieldErrors: errors };
  }
  try {
    await saveScenario(user.id, group.id, scenarioId.data, { name: name.data!, inputs }, await requestId());
  } catch (err) {
    if (err instanceof ScenarioError) redirect(`/groups/${group.id}/plan`);
    throw err;
  }
  redirect(`/groups/${group.id}/plan/${scenarioId.data}?saved=1`);
}

export async function archiveScenarioAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const scenarioId = uuidSchema.safeParse(formData.get("scenarioId") ?? "");
  if (!scenarioId.success) redirect(`/groups/${group.id}/plan`);
  if (formData.get("confirm") !== "yes") {
    return { status: "error", message: "Tick the box to confirm.", fieldErrors: { confirm: "Tick the box to confirm." } };
  }
  try {
    await archiveScenario(user.id, group.id, scenarioId.data, await requestId());
  } catch (err) {
    if (!(err instanceof ScenarioError)) throw err;
  }
  redirect(`/groups/${group.id}/plan?archived=1`);
}

// ---------------------------------------------------------------------------
// Lender confirmations
// ---------------------------------------------------------------------------

export async function addConfirmationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const errors: Record<string, string> = {};
  const lender = plain(text(formData, "lenderName"), 80, "the lender’s name");
  const product = plain(text(formData, "product"), 120, "the product", false);
  const what = plain(text(formData, "whatConfirmed"), 600, "what the lender confirmed");
  const howRaw = text(formData, "how");
  const date = pastDate(text(formData, "confirmedOn"));
  if (isError(lender)) errors.lenderName = lender.error;
  if (isError(product)) errors.product = product.error;
  if (isError(what)) errors.whatConfirmed = what.error;
  if (!(howRaw in CONFIRMATION_HOW)) errors.how = "Choose how they told you.";
  if (isError(date)) errors.confirmedOn = date.error;
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  if (!(await allow(LIMITS.confirmationPerUser, user.id))) {
    return { status: "error", message: "You’ve added a lot of notes recently. Please try again later." };
  }
  await addConfirmation(
    user.id,
    group.id,
    {
      lenderName: lender as string,
      product: product as string | null,
      whatConfirmed: what as string,
      how: howRaw as ConfirmationHow,
      confirmedOn: date as string,
    },
    await requestId(),
  );
  redirect(`/groups/${group.id}/lenders?added=1#confirmations`);
}

export async function withdrawConfirmationAction(formData: FormData) {
  const { user, group } = await memberContext(formData);
  const id = uuidSchema.safeParse(formData.get("confirmationId") ?? "");
  if (id.success) await withdrawConfirmation(user.id, group.id, id.data, await requestId());
  redirect(`/groups/${group.id}/lenders?withdrawn=1#confirmations`);
}

// ---------------------------------------------------------------------------
// Handoffs
// ---------------------------------------------------------------------------

export async function createHandoffAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, group } = await memberContext(formData);
  const partnerId = uuidSchema.safeParse(formData.get("partnerId") ?? "");
  if (!partnerId.success) redirect(`/groups/${group.id}/professionals`);
  const fields = formData
    .getAll("fields")
    .map(String)
    .filter((f): f is ShareableField => (SHAREABLE_FIELD_KEYS as string[]).includes(f));
  const scenarioRaw = text(formData, "scenarioId");
  const scenario = scenarioRaw ? uuidSchema.safeParse(scenarioRaw) : null;
  if (scenario && !scenario.success) return { status: "error", message: "Choose a scenario from the list." };
  if (formData.get("consent") !== "yes") {
    const message = "Tick the box to confirm you’ve read how this works.";
    return { status: "error", message, fieldErrors: { consent: message } };
  }
  if (!(await allow(LIMITS.handoffPerUser, user.id))) {
    return { status: "error", message: "You’ve made a lot of handoffs recently. Please try again later." };
  }
  let id: string;
  try {
    id = await createHandoff(
      user.id,
      group.id,
      { partnerId: partnerId.data, fields, scenarioId: scenario?.success ? scenario.data : null },
      await requestId(),
    );
  } catch (err) {
    if (err instanceof HandoffError) {
      const message =
        err.code === "contact_only"
          ? "For banks and housing finance companies you can only take their contact details for now."
          : err.code === "bad_scenario"
            ? "That scenario is no longer available."
            : "This professional is no longer listed.";
      return { status: "error", message };
    }
    throw err;
  }
  redirect(`/groups/${group.id}/professionals/handoffs/${id}`);
}

export async function withdrawHandoffAction(formData: FormData) {
  const { user, group } = await memberContext(formData);
  const id = uuidSchema.safeParse(formData.get("handoffId") ?? "");
  if (id.success) await withdrawHandoff(user.id, group.id, id.data, await requestId());
  redirect(`/groups/${group.id}/professionals?withdrawn=1`);
}

// ---------------------------------------------------------------------------
// Admin: partners and lender records
// ---------------------------------------------------------------------------

export async function savePartnerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const idRaw = text(formData, "id");
  const id = idRaw ? uuidSchema.safeParse(idRaw) : null;
  if (id && !id.success) redirect("/admin/partners");
  const errors: Record<string, string> = {};
  const name = plain(text(formData, "name"), 120, "a name");
  const area = plain(text(formData, "serviceArea"), 200, "the service area");
  const note = plain(text(formData, "verificationNote"), 300, "a note", false);
  const reg = plain(text(formData, "registrationIds"), 200, "registration numbers", false);
  const disclosure = plain(text(formData, "compensationDisclosure"), 300, "the disclosure", false);
  const category = text(formData, "category");
  const status = text(formData, "verificationStatus");
  const listing = text(formData, "status");
  const checked = pastDate(text(formData, "lastCheckedOn"));
  const stateCode = text(formData, "stateCode").toUpperCase();
  const email = text(formData, "contactEmail").toLowerCase();
  const phone = text(formData, "contactPhone");
  const website = text(formData, "website");
  if (isError(name)) errors.name = name.error;
  if (isError(area)) errors.serviceArea = area.error;
  if (isError(note)) errors.verificationNote = note.error;
  if (isError(reg)) errors.registrationIds = reg.error;
  if (isError(disclosure)) errors.compensationDisclosure = disclosure.error;
  if (!(PARTNER_CATEGORY_KEYS as string[]).includes(category)) errors.category = "Choose a category.";
  if (!(status in VERIFICATION_STATUS)) errors.verificationStatus = "Choose a status.";
  if (listing !== "listed" && listing !== "hidden") errors.status = "Choose whether it is listed.";
  if (isError(checked)) errors.lastCheckedOn = checked.error;
  if (!/^[A-Z]{2}$/.test(stateCode)) errors.stateCode = "Use the two-letter state code, like TG.";
  if (email && !z.string().email().max(254).safeParse(email).success) errors.contactEmail = "Enter a valid email address.";
  if (phone && !/^\+?[0-9 ()-]{6,20}$/.test(phone)) errors.contactPhone = "Use digits, spaces, brackets, + or -.";
  if (website && (!/^https:\/\/[^\s<>"]+$/.test(website) || website.length > 300)) errors.website = "Use a full https:// address.";
  if (!email && !phone && !website) errors.contactEmail = "Give at least one way to contact them.";
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  await savePartner(
    admin.id,
    id?.success ? id.data : null,
    {
      category: category as PartnerCategory,
      name: name as string,
      serviceArea: area as string,
      stateCode,
      marketId: stateCode === "TG" ? "in-tg-hyderabad" : null,
      verificationStatus: status as VerificationStatus,
      verificationNote: note as string | null,
      lastCheckedOn: checked as string,
      registrationIds: reg as string | null,
      compensationDisclosure: (disclosure as string | null) ?? "",
      contactEmail: email || null,
      contactPhone: phone || null,
      website: website || null,
      isDemo: formData.get("isDemo") === "yes",
      status: listing as "listed" | "hidden",
    },
    await requestId(),
  );
  redirect("/admin/partners?saved=1");
}

export async function saveLenderPolicyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const errors: Record<string, string> = {};
  const lender = plain(text(formData, "lenderName"), 80, "the lender’s name");
  const product = plain(text(formData, "product"), 160, "the product");
  const rule = plain(text(formData, "ruleText"), 800, "the rule, quoted from the source");
  const title = plain(text(formData, "sourceTitle"), 200, "the source title");
  const url = text(formData, "sourceUrl");
  const verified = pastDate(text(formData, "verifiedOn"));
  const topic = text(formData, "topic");
  const scope = text(formData, "scope");
  const market = text(formData, "marketId");
  if (isError(lender)) errors.lenderName = lender.error;
  if (isError(product)) errors.product = product.error;
  if (isError(rule)) errors.ruleText = rule.error;
  if (isError(title)) errors.sourceTitle = title.error;
  if (!/^https:\/\/[^\s<>"]+$/.test(url) || url.length > 500) errors.sourceUrl = "Use the full https:// address of the lender’s page.";
  if (isError(verified)) errors.verifiedOn = verified.error;
  if (!(topic in POLICY_TOPICS)) errors.topic = "Choose a topic.";
  if (!(scope in POLICY_SCOPE)) errors.scope = "Choose a scope.";
  if (market && market !== "in-tg-hyderabad") errors.marketId = "Choose a market.";
  if (Object.keys(errors).length) return { status: "error", message: "Check the highlighted answers.", fieldErrors: errors };
  await saveLenderPolicy(
    admin.id,
    null,
    {
      lenderName: lender as string,
      product: product as string,
      marketId: market || null,
      topic: topic as PolicyTopic,
      ruleText: rule as string,
      sourceTitle: title as string,
      sourceUrl: url,
      verifiedOn: verified as string,
      scope: scope as PolicyScope,
    },
    await requestId(),
  );
  redirect("/admin/lender-rules?saved=1");
}

export async function setLenderPolicyStatusAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = uuidSchema.safeParse(formData.get("id") ?? "");
  const status = formData.get("status");
  if (id.success && (status === "active" || status === "retired")) {
    await setLenderPolicyStatus(admin.id, id.data, status, await requestId());
  }
  redirect("/admin/lender-rules?saved=1");
}
