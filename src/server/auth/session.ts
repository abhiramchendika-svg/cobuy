import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { anonymous, withUser } from "../db";
import { hashToken, randomToken } from "../crypto";
import { env } from "../env";
import { hasRequiredConsents } from "../consent";

import { SESSION_TTL_SECONDS } from "./constants";

export { SESSION_TTL_SECONDS };

function secureCookies(): boolean {
  return env().APP_URL.startsWith("https://");
}

/** `__Host-` prefix forces Secure, Path=/ and no Domain, so subdomains cannot set it. */
export function sessionCookieName(): string {
  return secureCookies() ? "__Host-cobuy_session" : "cobuy_session";
}

export function newSessionToken(): string {
  return randomToken();
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(sessionCookieName(), token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export interface CurrentUser {
  id: string;
  email: string;
  displayName: string | null;
  deletionRequestedAt: Date | null;
  /** Signed in without an email address through "Try CoNest". */
  isGuest: boolean;
}

/** Resolves the session cookie to a user, once per request. Returns null when signed out. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(sessionCookieName())?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const userId = await anonymous(async (tx) => {
    const [row] = await tx<{ user_id: string | null }[]>`
      SELECT auth_session_user(${hashToken(token)}) AS user_id`;
    return row.user_id;
  });
  if (!userId) return null;
  const [user] = await withUser(userId, (tx) =>
    tx<{ id: string; email: string; display_name: string | null; deletion_requested_at: Date | null; is_guest: boolean }[]>`
      SELECT id, email, display_name, deletion_requested_at, is_guest FROM users WHERE id = ${userId}`,
  );
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    deletionRequestedAt: user.deletion_requested_at,
    isGuest: user.is_guest,
  };
});

/** For pages and actions that need a signed-in user who has accepted the current notices. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!(await hasRequiredConsents(user.id))) redirect("/welcome");
  return user;
}

/** For the welcome step itself: signed in, notices not yet required. */
export async function requireSignedIn(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

export async function signOutCurrentSession() {
  const store = await cookies();
  const token = store.get(sessionCookieName())?.value;
  if (token) {
    await anonymous((tx) => tx`SELECT auth_revoke_session(${hashToken(token)})`);
  }
  store.delete(sessionCookieName());
}

export async function signOutEverywhere(userId: string) {
  await withUser(userId, (tx) => tx`SELECT auth_revoke_all_sessions()`);
  (await cookies()).delete(sessionCookieName());
}
