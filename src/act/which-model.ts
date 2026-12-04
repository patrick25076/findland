import type { ActRemoteState } from "../../browser/boat/act-remote";

type Ask = NonNullable<ActRemoteState["ask"]>;

/** Filled in the next ship: until then a page that differs from the recipe stops the run. */
export async function askModel(_ask: Ask): Promise<number | null> {
  return null;
}
