import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireAdmin } from "@/server/admin";
import { flags } from "@/server/flags";
import { NO_COMPENSATION_DISCLOSURE } from "@/lib/partners";
import { todayIST } from "@/lib/dates";
import { PartnerForm } from "../PartnerForm";

export const metadata: Metadata = { title: "Add a partner" };

export default async function NewPartner() {
  await requireAdmin();
  const f = flags();
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">
        <Link href="/admin/partners" className="underline underline-offset-4">
          Partner directory
        </Link>
      </p>
      <PageHeader title="Add a partner" />
      <Card>
        <PartnerForm
          d={{
            id: "",
            category: "lawyer",
            name: "",
            serviceArea: "",
            stateCode: "TG",
            verificationStatus: "unverified",
            verificationNote: "",
            lastCheckedOn: todayIST(),
            registrationIds: "",
            compensationDisclosure: "",
            contactEmail: "",
            contactPhone: "",
            website: "",
            isDemo: false,
            status: "hidden",
          }}
          feesAllowed={f.partnerReferralFees}
          demoAllowed={f.demoSeed}
          fixedDisclosure={NO_COMPENSATION_DISCLOSURE}
          today={todayIST()}
        />
      </Card>
    </div>
  );
}
