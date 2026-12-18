import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { getCurrentUser } from "@/server/auth/session";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getCurrentUser()) redirect("/groups");
  const params = await searchParams;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Sign in" lead="New here? The same link creates your account." />
      {params["signed-out"] === "everywhere" && (
        <Notice tone="ok">You’ve been signed out on all devices.</Notice>
      )}
      <Card>
        <SignInForm />
      </Card>
    </div>
  );
}
