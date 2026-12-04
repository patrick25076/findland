import type { ActRemoteState } from "../../browser/boat/act-remote";

// Asked only when a page differs from the recipe: which element on the page is the one this step means?
// The model sees the step in plain words and a list of the page's controls (no values, no guest details).
// It answers with one number from the list, or none. It never supplies a value and never picks the final button:
// the machine refuses any pick whose words say send, pay or confirm (riskyClick in browser/boat/act-guard.ts).

type Ask = NonNullable<ActRemoteState["ask"]>;

/** The index of the element to use, or null for none. Without a model key the answer is none and the run stops. */
export async function whichElement(ask: Ask): Promise<number | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const { askModel } = await import("@/act/which-model");
  return askModel(ask);
}
