import type { Metadata } from "next";
import { DraftLegalPage } from "@/components/DraftLegalPage";
import { NOTICES } from "@/server/consent";

export const metadata: Metadata = { title: "Terms of service (draft)" };

export default function TermsPage() {
  return (
    <DraftLegalPage
      title="Terms of service"
      version={NOTICES.terms_of_service.version}
      points={[
        "This service helps a private group plan and keep records for a possible joint home purchase. It is a planning and record-keeping tool only.",
        "It is not a lender, loan marketplace, real estate agent, law firm, title verifier, escrow service or investment adviser, and nothing in it is a loan offer, approval, valuation or legal opinion.",
        "The service never collects, holds or moves your money. Payments happen directly between you and your bank, lender, seller or other regulated provider.",
        "Legal ownership of a property is set by your registered sale deed, not by anything recorded here.",
        "You may consult any lender, property professional or independent lawyer you choose.",
      ]}
    />
  );
}
