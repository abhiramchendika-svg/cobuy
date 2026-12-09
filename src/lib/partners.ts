/** Labels for the partner directory. */

export const PARTNER_CATEGORIES = {
  bank: "Bank",
  hfc: "Housing finance company",
  lawyer: "Lawyer",
  agent: "Property agent",
} as const;
export type PartnerCategory = keyof typeof PARTNER_CATEGORIES;
export const PARTNER_CATEGORY_KEYS = Object.keys(PARTNER_CATEGORIES) as PartnerCategory[];

/** Lending categories: while FLAG_LENDER_DATA_HANDOFF is off, handoffs to these share contact details only. */
export const LENDING_CATEGORIES: readonly PartnerCategory[] = ["bank", "hfc"];

export const VERIFICATION_STATUS = {
  verified: "Checked by our team",
  unverified: "Not yet checked",
  lapsed: "Check is out of date",
} as const;
export type VerificationStatus = keyof typeof VERIFICATION_STATUS;

/** Used for every record while FLAG_PARTNER_REFERRAL_FEES is off. */
export const NO_COMPENSATION_DISCLOSURE = "No payment or referral relationship: this professional does not pay us and we do not pay them.";
