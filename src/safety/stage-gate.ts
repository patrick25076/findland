import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { STAGE_COOKIE, STAGE_HEADER, stageAllowed } from "./stage-key";

// The stage key for pages and server actions (see stage-key.ts). Routes use stageRefusal(req) instead.

export async function stageOk(): Promise<boolean> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return stageAllowed({ cookie: jar.get(STAGE_COOKIE)?.value, header: head.get(STAGE_HEADER) });
}

/** First line of a team page: sends a visitor without the key to /stage, and back here after it. */
export async function requireStagePage(path: string): Promise<void> {
  if (!(await stageOk())) redirect(`/stage?next=${encodeURIComponent(path)}`);
}

/** First line of a team server action: nothing runs without the key. */
export async function requireStageAction(): Promise<void> {
  if (!(await stageOk())) redirect("/stage");
}
