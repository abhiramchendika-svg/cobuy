/** Labels for lender records and confirmations. */

export const POLICY_TOPICS = {
  co_owners: "Co-owners and co-applicants",
  co_applicants: "Whether a co-applicant is needed",
  joint_income: "Adding a co-applicant's income",
  other: "Other",
} as const;
export type PolicyTopic = keyof typeof POLICY_TOPICS;

export const POLICY_SCOPE = {
  published: "Published by the lender (general, not for your case)",
  case_confirmed: "Confirmed by the lender for a specific case",
} as const;
export type PolicyScope = keyof typeof POLICY_SCOPE;

export const CONFIRMATION_HOW = {
  in_person: "In person",
  phone: "Phone call",
  email: "Email",
  letter: "Letter or written offer",
  other: "Other",
} as const;
export type ConfirmationHow = keyof typeof CONFIRMATION_HOW;
