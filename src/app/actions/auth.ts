"use server";

import { redirect } from "next/navigation";
import { emailSchema, loginTokenSchema, displayNameSchema } from "@/lib/validation";
import { requestMagicLink, completeSignIn } from "@/server/auth/magic-link";
import {
  newSessionToken,
  requireSignedIn,
  requireUser,
  setSessionCookie,
  signOutCurrentSession,
  signOutEverywhere,
} from "@/server/auth/session";
import { clientIp, requestId } from "@/server/request";
import { allow, LIMITS } from "@/server/rate-limit";
import { acceptRequiredNotices, hasRequiredConsents } from "@/server/consent";
import { z } from "zod";
import { flags } from "@/server/flags";
import { seedDemoGroup, startGuestSession } from "@/server/guest";
import { log } from "@/server/log";

export type FormState = { status: "idle" } | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export async function requestSignInLink(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!flags().emailSignIn) return { status: "error", message: "Email sign-in is turned off. Use “Start exploring” instead." };
  const parsed = emailSchema.safeParse(formData.get("email") ?? "");
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Enter a valid email address.";
    return { status: "error", message, fieldErrors: { email: message } };
  }
  const result = await requestMagicLink(parsed.data, await clientIp());
  if (!result.ok) {
    return {
      status: "error",
      message: "Too many sign-in requests. Please wait an hour and try again.",
    };
  }
  redirect("/sign-in/check-email");
}

export type VerifyState = { status: "idle" } | { status: "error"; message: string };

export async function verifySignIn(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  if (!flags().emailSignIn) return { status: "error", message: "Email sign-in is turned off." };
  if (!(await allow(LIMITS.verifyPerIp, await clientIp()))) {
    return { status: "error", message: "Too many attempts. Please wait 15 minutes and try again." };
  }
  const token = loginTokenSchema.safeParse(formData.get("token") ?? "");
  const invalid: VerifyState = {
    status: "error",
    message: "This sign-in link has expired or was already used. Request a new one.",
  };
  if (!token.success) return invalid;
  const sessionToken = newSessionToken();
  const userId = await completeSignIn(token.data, sessionToken);
  if (!userId) return invalid;
  await setSessionCookie(sessionToken);
  redirect((await hasRequiredConsents(userId)) ? "/groups" : "/welcome");
}

const welcomeSchema = z.object({
  displayName: displayNameSchema,
  acceptTerms: z.literal("on", { error: "Please accept the terms to continue." }),
  acceptPrivacy: z.literal("on", { error: "Please accept the privacy notice to continue." }),
});

export async function completeWelcome(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireSignedIn();
  const parsed = welcomeSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    acceptTerms: formData.get("acceptTerms") ?? undefined,
    acceptPrivacy: formData.get("acceptPrivacy") ?? undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
  }
  await acceptRequiredNotices(user.id, parsed.data.displayName, await requestId());
  redirect("/groups");
}

const guestSchema = z.object({
  displayName: z.union([z.literal(""), displayNameSchema]),
  acceptTerms: z.literal("on", { error: "Please accept the terms to continue." }),
  acceptPrivacy: z.literal("on", { error: "Please accept the privacy notice to continue." }),
});

/**
 * Guest access: opens a session with no email address, records the notices, fills a demo group
 * and takes the visitor into it (or back to an invitation they arrived with).
 */
export async function startGuest(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = guestSchema.safeParse({
    displayName: String(formData.get("displayName") ?? "").trim(),
    acceptTerms: formData.get("acceptTerms") ?? undefined,
    acceptPrivacy: formData.get("acceptPrivacy") ?? undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
  }
  if (!(await allow(LIMITS.guestPerIp, await clientIp()))) {
    return { status: "error", message: "Too many new guest sessions from this network. Please wait an hour and try again." };
  }
  const sessionToken = newSessionToken();
  const { userId, personaIds } = await startGuestSession(sessionToken);
  await setSessionCookie(sessionToken);
  await acceptRequiredNotices(userId, parsed.data.displayName || "Guest", await requestId());
  let demoGroupId: string | null = null;
  try {
    demoGroupId = await seedDemoGroup(userId, personaIds);
  } catch (err) {
    // The guest can still use everything; they just start without the sample group.
    log("error", "guest.demo_seed_failed", { errorName: err instanceof Error ? err.name : "unknown" });
  }
  if (formData.get("hasInvite") === "1") redirect("/join");
  redirect(demoGroupId ? `/groups/${demoGroupId}?demo=1` : "/groups");
}

export async function signOut() {
  await signOutCurrentSession();
  redirect("/");
}

export async function signOutAllDevices() {
  const user = await requireUser();
  await signOutEverywhere(user.id);
  redirect("/sign-in?signed-out=everywhere");
}
