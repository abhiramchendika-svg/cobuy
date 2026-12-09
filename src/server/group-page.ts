import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "./auth/session";
import { getGroup } from "./groups";
import { uuidSchema } from "@/lib/validation";

/** Shared guard for every group page: signed in, valid id, active member. Otherwise 404. */
export async function loadGroupPage(params: Promise<{ groupId: string }>) {
  const user = await requireUser();
  const { groupId } = await params;
  if (!uuidSchema.safeParse(groupId).success) notFound();
  const group = await getGroup(user.id, groupId);
  if (!group) notFound();
  return { user, group };
}
