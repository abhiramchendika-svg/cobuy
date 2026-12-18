import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/Button";
import { Card, PlanningToolNote } from "@/components/ui/Card";
import { getCurrentUser } from "@/server/auth/session";

export default async function Home() {
  if (await getCurrentUser()) redirect("/groups");
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold leading-tight text-ink sm:text-4xl">Plan a home together, with people you trust</h1>
        <p className="max-w-prose text-lg leading-8 text-ink-muted">
          A private workspace for family and friends exploring a joint home purchase in Hyderabad. Share only what you
          choose, keep decisions in one place, and arrive prepared for your lender and lawyer.
        </p>
      </header>
      <div>
        <ButtonLink href="/sign-in">Sign in or create an account</ButtonLink>
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">What it does</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-base leading-7 text-ink">
          <li>Private groups you join by invitation only.</li>
          <li>Your financial inputs stay private unless you choose to share them.</li>
          <li>Checklists for the conversations you need with lenders and an independent lawyer.</li>
        </ul>
      </Card>
      <PlanningToolNote />
    </div>
  );
}
