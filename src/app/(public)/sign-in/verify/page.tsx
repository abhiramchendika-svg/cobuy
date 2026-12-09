import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/Card";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = { title: "Finish signing in", referrer: "no-referrer" };

export default function VerifyPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Finish signing in" lead="One more step, so link scanners in email apps can’t use your link." />
      <Card>
        <VerifyForm />
      </Card>
    </div>
  );
}
