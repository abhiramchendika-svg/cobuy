import { formatRupees } from "./money";
import { INTENDED_USE, OCCUPANCY, SHAREABLE_FIELDS, TIMELINE, type MemberProfile, type ShareableField } from "./profile";
import { PROVENANCE, type Provenance, type ScenarioInputKey, type ScenarioResult, type ScenarioValues } from "./scenario";

export interface HandoffScenario {
  name: string;
  values: ScenarioValues;
  meta: Partial<Record<ScenarioInputKey, { provenance: Provenance; sourceNote: string | null }>>;
  result: ScenarioResult;
}

const range = (min: bigint | null, max: bigint | null, suffix = "") =>
  min !== null && max !== null ? `${formatRupees(min)} to ${formatRupees(max)}${suffix}` : null;

/** One line per chosen item, using only the member's own answers. Unanswered items are left out. */
export function profileLines(p: MemberProfile, fields: readonly ShareableField[]): string[] {
  const lines: string[] = [];
  for (const f of fields) {
    let value: string | null = null;
    switch (f) {
      case "intended_use":
        value = p.intendedUse ? INTENDED_USE[p.intendedUse] + (p.intendedUseNote ? ` (${p.intendedUseNote})` : "") : null;
        break;
      case "target_locality":
        value = p.targetLocality;
        break;
      case "timeline":
        value = p.timeline ? TIMELINE[p.timeline] : null;
        break;
      case "contribution_range":
        value = range(p.contributionMinPaise, p.contributionMaxPaise);
        break;
      case "monthly_range":
        value = range(p.monthlyMinPaise, p.monthlyMaxPaise, " a month");
        break;
      case "occupancy_plan":
        value = p.occupancyPlan ? OCCUPANCY[p.occupancyPlan] : null;
        break;
      case "constraints_note":
        value = p.constraintsNote;
        break;
      case "share_approach_note":
        value = p.shareApproachNote;
        break;
    }
    if (value) lines.push(`${SHAREABLE_FIELDS[f]}: ${value}`);
  }
  return lines;
}

function tag(s: HandoffScenario, key: ScenarioInputKey): string {
  const m = s.meta[key];
  if (!m) return "";
  return ` (${PROVENANCE[m.provenance].short.toLowerCase()}${m.sourceNote ? `: ${m.sourceNote}` : ""})`;
}

export function scenarioLines(s: HandoffScenario): string[] {
  const v = s.values;
  const lines = [`Group scenario “${s.name}”, an illustration we worked out ourselves:`];
  if (v.price !== null) lines.push(`- Property price: ${formatRupees(v.price)}${tag(s, "price")}`);
  if (v.down_payment !== null) lines.push(`- Down payment: ${formatRupees(v.down_payment)}${tag(s, "down_payment")}`);
  if (v.interest_rate !== null) lines.push(`- Interest rate: ${v.interest_rate}% a year${tag(s, "interest_rate")}`);
  if (v.tenure_months !== null) lines.push(`- Tenure: ${v.tenure_months / 12} years${tag(s, "tenure_months")}`);
  if (s.result.ok) {
    lines.push(`- Loan amount: ${formatRupees(s.result.loanPaise)}`);
    lines.push(`- Illustrative EMI: ${formatRupees(s.result.emiPaise)} a month`);
  }
  return lines;
}

/** Plain text the member copies into their own email or message. */
export function buildHandoffText(input: {
  memberName: string;
  partnerName: string;
  appName: string;
  profile: MemberProfile | null;
  fields: readonly ShareableField[];
  scenario: HandoffScenario | null;
}): string {
  const out = [
    `Hello ${input.partnerName},`,
    "",
    `I’m ${input.memberName}. I’m exploring buying a home together with a small group of people I know, and I’d like to talk to you about it.`,
  ];
  const mine = input.profile ? profileLines(input.profile, input.fields) : [];
  if (mine.length) out.push("", "About me:", ...mine.map((l) => `- ${l}`));
  if (input.scenario) out.push("", ...scenarioLines(input.scenario));
  out.push(
    "",
    `I prepared this summary with ${input.appName}, a planning tool. The figures are our own estimates, not a loan offer or valuation.`,
  );
  return out.join("\n");
}
