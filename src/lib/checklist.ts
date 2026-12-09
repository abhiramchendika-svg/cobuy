/**
 * Readiness checklist items. These are prompts for the group's own discussion, not
 * advice. Item keys are stored in the database; wording can change without a migration.
 */
export const CHECKLIST_STATUS = {
  not_started: "Not started",
  discussing: "Discussing",
  agreed: "Agreed",
  not_applicable: "Doesn’t apply",
} as const;

export type ChecklistStatus = keyof typeof CHECKLIST_STATUS;

export interface ChecklistItem {
  key: string;
  section: string;
  title: string;
  prompt: string;
}

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    key: "goals_shared",
    section: "Getting started",
    title: "Everyone has filled in their goals",
    prompt: "Each member decides what to share. Private answers stay private.",
  },
  {
    key: "area_and_budget",
    section: "Getting started",
    title: "Target area and rough budget",
    prompt: "Which localities are you considering, and what total range feels comfortable for everyone?",
  },
  {
    key: "timeline_agreed",
    section: "Getting started",
    title: "Timeline",
    prompt: "When does each person need or want to buy? What happens if timelines differ?",
  },
  {
    key: "lender_coapplicant_rules",
    section: "Lenders",
    title: "Ask lenders about co-applicant and co-owner rules",
    prompt:
      "Lenders set their own rules on who can apply jointly and whether every owner must be a co-applicant. Write down which lender said what, and when.",
  },
  {
    key: "ownership_shares_discussion",
    section: "Ownership",
    title: "How ownership shares might be split",
    prompt:
      "A discussion input only. Legal ownership is set by the registered sale deed, which should state each person’s share explicitly.",
  },
  {
    key: "costs_split",
    section: "Ownership",
    title: "How costs will be split",
    prompt: "Down payment, EMIs, stamp duty and registration, maintenance, taxes, insurance and repairs.",
  },
  {
    key: "occupancy_and_renting",
    section: "Ownership",
    title: "Who lives there, and whether it can be rented",
    prompt: "Who will occupy the home, and what needs everyone’s agreement?",
  },
  {
    key: "independent_lawyer",
    section: "Professionals",
    title: "Choose an independent lawyer",
    prompt: "A lawyer enrolled in Telangana can advise on title, the sale deed and a co-ownership agreement.",
  },
];

export const CHECKLIST_KEYS = new Set(CHECKLIST_ITEMS.map((i) => i.key));
