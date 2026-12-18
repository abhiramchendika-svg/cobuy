import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireUser } from "@/server/auth/session";
import { DeleteForm } from "./DeleteForm";

export const metadata: Metadata = { title: "Delete account" };

export default async function DeleteAccountPage() {
  await requireUser();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Delete your account?"
        lead="We’ll record your request and email you before anything is erased. Records you added to a group’s shared history may be kept for that group, as the privacy notice will explain."
      />
      <Card>
        <DeleteForm />
      </Card>
    </div>
  );
}
