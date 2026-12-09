import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { withUser } from "./db";
import { requireUser } from "./auth/session";

/** True when the user is listed in platform_admins (checked by a database function). */
export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const [row] = await withUser(userId, (tx) => tx<{ ok: boolean }[]>`SELECT is_platform_admin() AS ok`);
  return row?.ok === true;
}

export const isCurrentUserAdmin = cache(async (userId: string) => isPlatformAdmin(userId));

/** Admin pages answer 404 to everyone else, so their existence is not revealed. */
export async function requireAdmin() {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  return user;
}
