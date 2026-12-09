import "server-only";
import { env } from "./env";

/**
 * Server-side feature flags. Each defaults to off. See docs/FEATURE_FLAGS.md for the
 * approval each one needs before it may be turned on in production.
 */
export function flags() {
  const e = env();
  return {
    partnerDirectoryPublic: e.FLAG_PARTNER_DIRECTORY_PUBLIC,
    partnerReferralFees: e.FLAG_PARTNER_REFERRAL_FEES,
    lenderDataHandoff: e.FLAG_LENDER_DATA_HANDOFF,
    legalTemplates: e.FLAG_LEGAL_TEMPLATES,
    jurisdictionCosts: e.FLAG_JURISDICTION_COSTS,
    demoSeed: e.FLAG_DEMO_SEED,
  } as const;
}
