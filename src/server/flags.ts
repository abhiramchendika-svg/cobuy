import "server-only";
import { env } from "./env";

export type Flags = {
  partnerDirectoryPublic: boolean;
  partnerReferralFees: boolean;
  lenderDataHandoff: boolean;
  legalTemplates: boolean;
  jurisdictionCosts: boolean;
  demoSeed: boolean;
  emailSignIn: boolean;
};

let overrides: Partial<Flags> | undefined;

/**
 * Server-side feature flags. Each defaults to off. See docs/FEATURE_FLAGS.md for the
 * approval each one needs before it may be turned on in production.
 */
export function flags(): Flags {
  const e = env();
  return {
    partnerDirectoryPublic: e.FLAG_PARTNER_DIRECTORY_PUBLIC,
    partnerReferralFees: e.FLAG_PARTNER_REFERRAL_FEES,
    lenderDataHandoff: e.FLAG_LENDER_DATA_HANDOFF,
    legalTemplates: e.FLAG_LEGAL_TEMPLATES,
    jurisdictionCosts: e.FLAG_JURISDICTION_COSTS,
    demoSeed: e.FLAG_DEMO_SEED,
    emailSignIn: e.FLAG_EMAIL_SIGN_IN,
    ...overrides,
  };
}

/** Integration tests only. Refused outside NODE_ENV=test. */
export function setFlagsForTests(f: Partial<Flags> | undefined) {
  if (process.env.NODE_ENV !== "test") throw new Error("setFlagsForTests is for tests only");
  overrides = f;
}
