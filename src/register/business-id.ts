const WEIGHTS = [7, 9, 10, 5, 8, 4, 2];

/** Finnish business ID check digit: weighted sum mod 11. A remainder of 1 is never issued. */
export function validBusinessId(id: string): boolean {
  const m = /^(\d{7})-(\d)$/.exec(id);
  if (!m) return false;
  const sum = WEIGHTS.reduce((acc, w, i) => acc + w * Number(m[1][i]), 0);
  const rest = sum % 11;
  if (rest === 1) return false;
  return Number(m[2]) === (rest === 0 ? 0 : 11 - rest);
}

/**
 * Business IDs written in a text, in order of first appearance, no doubles. Reads "1234567-8" and the VAT
 * form "FI12345678" (the same number). Anything that fails the check digit is dropped.
 */
export function findBusinessIds(text: string): string[] {
  const found: { at: number; id: string }[] = [];
  for (const m of text.matchAll(/(?<![\d-])(\d{7})-(\d)(?![\d-])/g)) found.push({ at: m.index, id: `${m[1]}-${m[2]}` });
  for (const m of text.matchAll(/\bFI[ ]?(\d{7})(\d)(?!\d)/g)) found.push({ at: m.index, id: `${m[1]}-${m[2]}` });
  found.sort((a, b) => a.at - b.at);
  return [...new Set(found.map((f) => f.id))].filter(validBusinessId);
}
