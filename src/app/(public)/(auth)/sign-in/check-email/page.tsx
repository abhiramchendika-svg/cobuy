import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Check your email" };

export default function CheckEmailPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Check your email" />
      <Card>
        <div className="flex flex-col gap-3 text-base leading-7 text-ink">
          <p role="status">If that address can receive email, a sign-in link is on its way. It works once and expires in 15 minutes.</p>
          <p className="text-ink-muted">
            Nothing arrived after a few minutes? Check spam, or{" "}
            <Link href="/sign-in" className="text-brand underline underline-offset-4">
              request a new link
            </Link>
            .
          </p>
        </div>
      </Card>
    </div>
  );
}
