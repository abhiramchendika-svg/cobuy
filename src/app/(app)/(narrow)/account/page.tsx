import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { requireUser } from "@/server/auth/session";
import { listConsents, NOTICES } from "@/server/consent";
import { signOutAllDevices } from "@/app/actions/auth";
import { cancelDeletionAction } from "@/app/actions/account";
import { formatDateTimeIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Account" };

const PURPOSE_LABELS: Record<string, string> = {
  terms_of_service: NOTICES.terms_of_service.title,
  privacy_notice: NOTICES.privacy_notice.title,
};

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const consents = await listConsents(user.id);
  const params = await searchParams;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Account" />

      {user.deletionRequestedAt && (
        <Notice tone="warn" title="Deletion requested" live={params.deletion === "requested"}>
          <p>
            You asked for your account to be deleted on {formatDateTimeIST(user.deletionRequestedAt)}. We’ll confirm by
            email before anything is erased.
          </p>
          <form action={cancelDeletionAction} className="mt-2">
            <button type="submit" className="font-semibold underline underline-offset-4">
              Cancel the request
            </button>
          </form>
        </Notice>
      )}

      <Card>
        <h2 className="mb-3 text-lg font-bold text-ink">Profile</h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-base sm:grid-cols-[10rem_1fr]">
          <dt className="text-ink-muted">Name</dt>
          <dd className="text-ink">{user.displayName}</dd>
          <dt className="text-ink-muted">{user.isGuest ? "Account" : "Email"}</dt>
          <dd className="break-all text-ink">
            {user.isGuest ? "Guest, no email address. It works only in this browser." : user.email}
          </dd>
        </dl>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-bold text-ink">Your consents</h2>
        <ul className="divide-y divide-line">
          {consents.map((c, i) => (
            <li key={i} className="flex flex-col gap-1 py-3">
              <span className="text-base text-ink">{PURPOSE_LABELS[c.purpose] ?? c.purpose}</span>
              <span className="text-sm text-ink-muted">
                Version {c.noticeVersion} · Given {formatDateTimeIST(c.grantedAt)}
                {c.withdrawnAt ? ` · Withdrawn ${formatDateTimeIST(c.withdrawnAt)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-bold text-ink">Security</h2>
        <p className="mb-3 text-base leading-7 text-ink-muted">
          Signed in somewhere you don’t recognise? Sign out on every device, then sign in again here.
        </p>
        <form action={signOutAllDevices}>
          <button
            type="submit"
            className="min-h-11 rounded-[var(--radius-control)] border border-line-strong bg-paper px-5 py-2.5 font-semibold text-ink hover:bg-canvas"
          >
            Sign out everywhere
          </button>
        </form>
      </Card>

      {!user.deletionRequestedAt && (
        <Card>
          <h2 className="mb-3 text-lg font-bold text-ink">Delete account</h2>
          <p className="mb-3 text-base leading-7 text-ink-muted">
            Ask us to delete your account and personal information. Some group records may need to be kept for a period;
            we’ll tell you which before anything is erased.
          </p>
          <Link href="/account/delete" className="text-base text-danger underline underline-offset-4">
            Request account deletion
          </Link>
        </Card>
      )}
    </div>
  );
}
