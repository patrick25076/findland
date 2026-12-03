import type { Fact } from "@/contracts/fact";

export const REGISTERED = "registered";

/** The stored trust line of a door, split for the card. Null when the door has none. */
export function registeredLine(facts: Fact[]): { text: string; businessId: string; url: string } | null {
  const fact = facts.find((f) => f.about === REGISTERED);
  const m = fact && /^(Registered company since \d{4}, status active)\. Business ID (\d{7}-\d)$/.exec(fact.value);
  return m ? { text: m[1], businessId: m[2], url: fact.sourceUrl } : null;
}

/** A stored copy of a door made before the register was asked keeps the line its town file holds. */
export function keepRegistered(facts: Fact[], fromTownFile: Fact[] | undefined): Fact[] {
  if (facts.some((f) => f.about === REGISTERED)) return facts;
  const line = fromTownFile?.find((f) => f.about === REGISTERED);
  return line ? [...facts, line] : facts;
}
