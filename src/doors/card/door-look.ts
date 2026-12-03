import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";

export function factsAbout(door: Door, about: string): Fact[] {
  return door.facts.filter((f) => f.about === about);
}

export function logoFact(door: Door): Fact | undefined {
  return factsAbout(door, "logo")[0] ?? factsAbout(door, "image")[0];
}

// Remote logos go through our own route so the browser may read their pixels for the accent colour.
export function logoSrc(door: Door): string | undefined {
  const f = logoFact(door);
  if (!f) return undefined;
  if (f.value.startsWith("data:image/")) return f.value;
  return `/earnings/logo/${encodeURIComponent(door.id)}`;
}

export function fallbackAccent(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 38%)`;
}

export function shortSource(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
