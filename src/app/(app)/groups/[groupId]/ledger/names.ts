import type { LedgerVersion, Person } from "@/server/ledger";

export function personName(people: Map<string, Person>, id: string | null) {
  if (!id) return "";
  const p = people.get(id);
  if (!p) return "A former member";
  return p.active ? p.name : `${p.name} (left the group)`;
}

export function entryTitle(v: LedgerVersion, people: Map<string, Person>) {
  return v.kind === "expense" ? v.description : `${personName(people, v.paidBy)} repaid ${personName(people, v.paidTo)}`;
}
