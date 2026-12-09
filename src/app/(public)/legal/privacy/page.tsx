import type { Metadata } from "next";
import { DraftLegalPage } from "@/components/DraftLegalPage";
import { NOTICES } from "@/server/consent";

export const metadata: Metadata = { title: "Privacy notice (draft)" };

export default function PrivacyPage() {
  return (
    <DraftLegalPage
      title="Privacy notice"
      version={NOTICES.privacy_notice.version}
      points={[
        "What we collect: your email address, the name you choose, and the planning information you enter. We do not ask for PAN, Aadhaar, bank statements, account credentials or credit reports.",
        "Why: to sign you in, run the groups you join, and keep a record of your consents and of actions taken in your groups.",
        "Who sees it: information you mark private is visible only to you. Information you share is visible to active members of that group. Nothing is shared with a lender, lawyer or other professional unless you give separate consent at that moment.",
        "Where: data is stored with providers in India where available. Any provider outside India will be listed here before launch.",
        "Your choices: you can withdraw consent, leave a group, export your records and ask for your account to be deleted from your Account page.",
        "Contact: a grievance contact will be named here before launch.",
      ]}
    />
  );
}
