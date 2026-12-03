// How a person asks for each offer on the phone. Same order as HUSKY_OFFERS.
export const HUSKY_SPOKEN = ["a two hour husky safari", "a half-day husky safari", "a one hour kennel visit"] as const;

/**
 * The farm's offer a request names, in spoken words. The voice assistant says this on the call, and the
 * form and the confirm page show the same words. "Husky safari, 2 hours" and a plain "husky safari" are
 * the two hour safari. Something the farm does not list is kept as the guest wrote it.
 */
export function huskySpokenWhat(what: string): string {
  const t = what.toLowerCase();
  if (/kennel/.test(t)) return HUSKY_SPOKEN[2];
  if (!/husk|safari|sled/.test(t)) return what.trim();
  if (/half|\b4\s*(h|hours?)\b|four\s+hours?|lunch/.test(t)) return HUSKY_SPOKEN[1];
  return HUSKY_SPOKEN[0];
}
