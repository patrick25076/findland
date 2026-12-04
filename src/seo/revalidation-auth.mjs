import { timingSafeEqual } from "node:crypto";
export function revalidationAuthorization(header, secret) {
  if (!secret) return 503;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return 401;
  const supplied = Buffer.from(header.slice(7), "utf8");
  const expected = Buffer.from(secret, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? 200 : 401;
}
