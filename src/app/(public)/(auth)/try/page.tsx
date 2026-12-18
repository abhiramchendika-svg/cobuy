import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { GuestStart } from "../sign-in/GuestStart";

export const metadata: Metadata = { title: "Try CoNest" };

/** Guest access, available whether or not email sign-in is on. */
export default async function TryPage() {
  if (await getCurrentUser()) redirect("/groups");
  return <GuestStart />;
}
