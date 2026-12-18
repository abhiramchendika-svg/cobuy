import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireSignedIn } from "@/server/auth/session";
import { hasRequiredConsents } from "@/server/consent";
import { WelcomeForm } from "./WelcomeForm";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const user = await requireSignedIn();
  if (await hasRequiredConsents(user.id)) redirect("/groups");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Welcome"
        lead="We only ask for what’s needed to run your account. You’ll never be asked for PAN, Aadhaar, bank details or a credit score to use the planning tools."
      />
      <Card>
        <WelcomeForm defaultName={user.displayName ?? ""} />
      </Card>
    </div>
  );
}
