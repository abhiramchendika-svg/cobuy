/**
 * Co-ownership topics from the brief. These are prompts for the group to discuss and then
 * take to an independent lawyer. They are not advice, and nothing here is a legal document.
 * Topic keys are stored in the database; wording can change without a migration.
 */

export const TOPIC_STATUS = {
  not_started: "Not started",
  discussing: "Discussing",
  agreed_in_principle: "Agreed in principle",
  ask_lawyer: "Ask our lawyer",
  not_applicable: "Doesn’t apply",
} as const;
export type TopicStatus = keyof typeof TOPIC_STATUS;
export const TOPIC_STATUS_KEYS = Object.keys(TOPIC_STATUS) as TopicStatus[];

export interface Topic {
  key: string;
  title: string;
  questions: string[];
  /** Points to raise with a lawyer. Kept general and attributed; never a legal conclusion. */
  forLawyer?: string;
}

export const TOPICS: Topic[] = [
  {
    key: "ownership_shares",
    title: "Ownership shares and contributions",
    questions: [
      "What share of the home will each person own?",
      "Should shares follow what each person pays upfront, what they pay over time, or something else?",
      "What happens to shares if one person later pays more or less than planned?",
    ],
    forLawyer:
      "Legal ownership is set by the registered sale deed. The Transfer of Property Act, 1882 (section 45) has a rule about shares when a deed doesn’t state them, so ask your lawyer to state each person’s share in the deed.",
  },
  {
    key: "payments",
    title: "Who pays for what",
    questions: [
      "How will the down payment, stamp duty and registration be split?",
      "How will EMIs be split, and from which account will they be paid?",
      "Who pays property tax, maintenance, insurance, repairs and improvements, and in what proportion?",
    ],
  },
  {
    key: "occupancy",
    title: "Living there and renting it out",
    questions: [
      "Who will live in the home, and does anyone pay rent to the others?",
      "Can the home, or part of it, be rented out? Who decides, and how is rent shared?",
    ],
  },
  {
    key: "decisions",
    title: "How decisions are made",
    questions: [
      "Which decisions need everyone to agree (for example selling, renting, major works, refinancing)?",
      "Which decisions can a majority make, and how are votes counted?",
      "How will you keep a record of decisions?",
    ],
  },
  {
    key: "missed_payments",
    title: "Missed contributions and loan default",
    questions: [
      "What happens if someone misses a contribution or an EMI share?",
      "Will others cover it, and how is that repaid or reflected?",
      "What will you do if the loan falls into arrears?",
    ],
    forLawyer: "Ask your lender and lawyer how joint liability works on your loan: each co-applicant may be responsible for the whole amount.",
  },
  {
    key: "disputes",
    title: "Disagreements",
    questions: [
      "How will you try to resolve a disagreement before it becomes a dispute?",
      "Would you use a mediator, and how would you choose one?",
    ],
  },
  {
    key: "life_changes",
    title: "Changes in someone’s life",
    questions: [
      "What happens if someone marries, moves city, loses income or falls ill?",
      "What happens if one of you dies?",
    ],
  },
  {
    key: "buyout",
    title: "Buying out a co-owner",
    questions: [
      "If someone wants to leave, can the others buy their share first?",
      "How would the share be valued (for example an independent valuer), and how quickly must the others decide?",
      "How would a buyout be funded, and what does the lender need to agree to?",
    ],
  },
  {
    key: "sale_exit",
    title: "Selling or leaving",
    questions: [
      "Under what conditions would you sell the whole home?",
      "Can someone sell or transfer their share to an outsider, and what must happen first?",
      "What notice must be given, and how are sale proceeds and costs split?",
    ],
    forLawyer:
      "A share may be transferable in law but that doesn’t mean a buyer, lender consent, a simple valuation or a quick exit. Ask your lawyer and lender what would apply.",
  },
  {
    key: "heirs",
    title: "Heirs and beneficiaries",
    questions: [
      "Has each person made a will that covers their share, and named a nominee where relevant?",
      "Would heirs be able to keep the share, or should the others be able to buy it?",
    ],
  },
];

export const TOPIC_KEYS = new Set(TOPICS.map((t) => t.key));
