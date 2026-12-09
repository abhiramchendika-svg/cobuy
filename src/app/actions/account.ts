"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { cancelAccountDeletion, requestAccountDeletion } from "@/server/account";
import { requestId } from "@/server/request";
import type { FormState } from "./auth";

export async function requestDeletionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (formData.get("confirm") !== "on") {
    return { status: "error", message: "Tick the box to confirm.", fieldErrors: { confirm: "Required." } };
  }
  await requestAccountDeletion(user.id, await requestId());
  redirect("/account?deletion=requested");
}

export async function cancelDeletionAction() {
  const user = await requireUser();
  await cancelAccountDeletion(user.id, await requestId());
  redirect("/account");
}
