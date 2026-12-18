import { Card, PageHeader } from "@/components/ui/Card";
import { GuestStartForm } from "./GuestStartForm";

export function GuestStart() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Try CoNest"
        lead="No email or password. You get your own guest space with a demo group to explore, and you can create your own groups too."
      />
      <Card>
        <GuestStartForm />
      </Card>
      <p className="text-sm leading-6 text-ink-muted">
        Your guest space lives in this browser. If you sign out or clear your cookies, you won’t be able to get back in.
      </p>
    </div>
  );
}
