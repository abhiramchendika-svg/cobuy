import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireAdmin } from "@/server/admin";
import { flags } from "@/server/flags";
import { getPartnerForAdmin } from "@/server/partners";
import { NO_COMPENSATION_DISCLOSURE } from "@/lib/partners";
import { todayIST } from "@/lib/dates";
import { uuidSchema } from "@/lib/validation";
import { PartnerForm } from "../PartnerForm";

export const metadata: Metadata = { title: "Edit partner" };

export default async function EditPartner({ params }: PageProps<"/admin/partners/[partnerId]">) {
  const admin = await requireAdmin();
  const { partnerId } = await params;
  if (!uuidSchema.safeParse(partnerId).success) notFound();
  const p = await getPartnerForAdmin(admin.id, partnerId);
  if (!p) notFound();
  const f = flags();
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm">
        <Link href="/admin/partners" className="underline underline-offset-4">
          Partner directory
        </Link>
      </p>
      <PageHeader title={`Edit ${p.name}`} />
      <Card>
        <PartnerForm
          d={{
            id: p.id,
            category: p.category,
            name: p.name,
            serviceArea: p.serviceArea,
            stateCode: p.stateCode,
            verificationStatus: p.verificationStatus,
            verificationNote: p.verificationNote ?? "",
            lastCheckedOn: p.lastCheckedOn,
            registrationIds: p.registrationIds ?? "",
            compensationDisclosure: p.compensationDisclosure,
            contactEmail: p.contactEmail ?? "",
            contactPhone: p.contactPhone ?? "",
            website: p.website ?? "",
            isDemo: p.isDemo,
            status: p.status,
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
