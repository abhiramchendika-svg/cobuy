import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/server/auth/session";
import { isPlatformAdmin } from "@/server/admin";

/** Everything under (app) needs a signed-in user who has accepted the current notices. */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell signedIn guest={user.isGuest} admin={await isPlatformAdmin(user.id)}>
      {children}
    </AppShell>
  );
}
