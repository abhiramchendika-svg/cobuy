import "server-only";
import { anonymous } from "../db";
import { hashToken, randomToken } from "../crypto";
import { emailSender } from "../email";
import { env } from "../env";
import { allow, LIMITS } from "../rate-limit";
import { LOGIN_TOKEN_TTL_SECONDS, SESSION_TTL_SECONDS } from "./constants";

export { LOGIN_TOKEN_TTL_SECONDS };

export type RequestLinkResult = { ok: true } | { ok: false; reason: "rate_limited" };

/**
 * Sends a single-use sign-in link. The response never reveals whether the address
 * already has an account.
 */
export async function requestMagicLink(email: string, ip: string): Promise<RequestLinkResult> {
  const [ipOk, emailOk] = [
    await allow(LIMITS.signInPerIp, ip),
    await allow(LIMITS.signInPerEmail, email),
  ];
  if (!ipOk || !emailOk) return { ok: false, reason: "rate_limited" };

  const token = randomToken();
  await anonymous(
    (tx) => tx`SELECT auth_create_login_token(${email}, ${hashToken(token)}, ${LOGIN_TOKEN_TTL_SECONDS})`,
  );
  // The link opens a confirmation page; the token is only consumed by a POST from that
  // page, so email scanners that prefetch links cannot use it up.
  const link = `${env().APP_URL}/sign-in/verify#token=${token}`;
  await emailSender().send({
    to: email,
    subject: "Your sign-in link",
    text: [
      "Use this link to sign in. It works once and expires in 15 minutes.",
      "",
      link,
      "",
      "If you didn't ask for this, you can ignore this email.",
    ].join("\n"),
  });
  return { ok: true };
}

/** Consumes a login token and opens a session. Returns the user id, or null if the link is invalid. */
export async function completeSignIn(
  loginToken: string,
  sessionToken: string,
): Promise<string | null> {
  return anonymous(async (tx) => {
    const [row] = await tx<{ user_id: string | null }[]>`
      SELECT auth_sign_in(${hashToken(loginToken)}, ${hashToken(sessionToken)}, ${SESSION_TTL_SECONDS}) AS user_id`;
    return row.user_id;
  });
}
