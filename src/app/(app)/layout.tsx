import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/server/auth/session";

/** Everything under (app) needs a signed-in user who has accepted the current notices. */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <AppShell signedIn>{children}</AppShell>;
}
