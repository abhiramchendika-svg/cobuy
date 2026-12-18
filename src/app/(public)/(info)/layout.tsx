import { AppShell } from "@/components/AppShell";

export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell signedIn={false}>
      <div className="mx-auto max-w-3xl">{children}</div>
    </AppShell>
  );
}
