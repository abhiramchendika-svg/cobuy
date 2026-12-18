import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { getCurrentUser } from "@/server/auth/session";
import { flags } from "@/server/flags";
import { SignInForm } from "./SignInForm";
import { GuestStart } from "./GuestStart";

export async function generateMetadata(): Promise<Metadata> {
  return { title: flags().emailSignIn ? "Sign in" : "Try CoNest" };
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getCurrentUser()) redirect("/groups");
  // Email sign-in is off for now (18 Dec 2026): this page is the guest start instead.
  if (!flags().emailSignIn) return <GuestStart />;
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
      <p className="text-sm text-ink-muted">
        Just looking?{" "}
        <Link href="/try" className="font-semibold text-brand underline underline-offset-4">
          Try CoNest as a guest
        </Link>
        .
      </p>
    </div>
  );
}
