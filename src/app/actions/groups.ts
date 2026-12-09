"use server";

import { redirect } from "next/navigation";
import { groupNameSchema, idempotencyKeySchema, uuidSchema } from "@/lib/validation";
import { requireUser } from "@/server/auth/session";
import { createGroup, GroupActionError, leaveGroup, listActiveMarkets } from "@/server/groups";
import { allow, LIMITS } from "@/server/rate-limit";
import { requestId } from "@/server/request";
import type { FormState } from "./auth";

export async function createGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = groupNameSchema.safeParse(formData.get("name") ?? "");
  const key = idempotencyKeySchema.safeParse(formData.get("idempotencyKey") ?? "");
  const marketId = String(formData.get("marketId") ?? "");
  if (!name.success) {
    const message = name.error.issues[0]?.message ?? "Check the group name.";
    return { status: "error", message, fieldErrors: { name: message } };
  }
  if (!key.success) return { status: "error", message: "Something went wrong. Reload the page and try again." };
  const markets = await listActiveMarkets(user.id);
  if (!markets.some((m) => m.id === marketId)) {
    return { status: "error", message: "Choose a location from the list.", fieldErrors: { marketId: "Choose a location." } };
  }
  if (!(await allow(LIMITS.createGroupPerUser, user.id))) {
    return { status: "error", message: "You’ve created several groups recently. Please try again later." };
  }
  const groupId = await createGroup(user.id, {
    name: name.data,
    marketId,
    idempotencyKey: key.data,
    requestId: await requestId(),
  });
  redirect(`/groups/${groupId}`);
}

export async function leaveGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = uuidSchema.safeParse(formData.get("groupId") ?? "");
  if (!groupId.success) redirect("/groups");
  if (formData.get("confirm") !== "on") {
    return { status: "error", message: "Tick the box to confirm you want to leave.", fieldErrors: { confirm: "Required." } };
  }
  try {
    await leaveGroup(user.id, groupId.data);
  } catch (err) {
    if (err instanceof GroupActionError && err.code === "last_owner") {
      return {
        status: "error",
        message: "You’re the only owner. Another member needs to become an owner before you can leave.",
      };
    }
    if (err instanceof GroupActionError) redirect("/groups");
    throw err;
  }
  redirect("/groups?left=1");
}
