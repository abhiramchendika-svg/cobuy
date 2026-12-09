/** Member goals: field definitions shared by forms, server validation and display. */

export const INTENDED_USE = {
  primary_residence: "Primary residence",
  multi_family: "Multi-family home (live in one part, others live in or rent the rest)",
  other: "Something else",
} as const;

export const TIMELINE = {
  within_6_months: "Within 6 months",
  "6_to_12_months": "6 to 12 months",
  "1_to_2_years": "1 to 2 years",
  over_2_years: "More than 2 years",
  undecided: "Not sure yet",
} as const;

export const OCCUPANCY = {
  will_live_there: "I plan to live there",
  may_live_there: "I might live there",
  will_not_live_there: "I don’t plan to live there",
  undecided: "Not sure yet",
} as const;

/** Each shareable item, in display order. Ranges share as a pair. */
export const SHAREABLE_FIELDS = {
  intended_use: "Intended use",
  target_locality: "Target area",
  timeline: "Timeline",
  contribution_range: "Upfront contribution range",
  monthly_range: "Monthly contribution range",
  occupancy_plan: "Living there",
  constraints_note: "Practical constraints",
  share_approach_note: "Thoughts on ownership shares",
} as const;

export type ShareableField = keyof typeof SHAREABLE_FIELDS;
export const SHAREABLE_FIELD_KEYS = Object.keys(SHAREABLE_FIELDS) as ShareableField[];

export interface MemberProfile {
  intendedUse: keyof typeof INTENDED_USE | null;
  intendedUseNote: string | null;
  targetLocality: string | null;
  timeline: keyof typeof TIMELINE | null;
  contributionMinPaise: bigint | null;
  contributionMaxPaise: bigint | null;
  monthlyMinPaise: bigint | null;
  monthlyMaxPaise: bigint | null;
  occupancyPlan: keyof typeof OCCUPANCY | null;
  constraintsNote: string | null;
  shareApproachNote: string | null;
  sharedFields: ShareableField[];
}

export const EMPTY_PROFILE: MemberProfile = {
  intendedUse: null,
  intendedUseNote: null,
  targetLocality: null,
  timeline: null,
  contributionMinPaise: null,
  contributionMaxPaise: null,
  monthlyMinPaise: null,
  monthlyMaxPaise: null,
  occupancyPlan: null,
  constraintsNote: null,
  shareApproachNote: null,
  sharedFields: [],
};
