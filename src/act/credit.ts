import { creem } from "@/creem/creem-api";
import { creemConfigured, creemWallet } from "@/creem/instance";

// One prepaid credit per confirmed booking run, from the team's wallet in CREEM test mode.
// The wallet is the credits account of the customer "team-act". It gets 30 test credits once.

export const TEAM_WALLET = "team-act";
const GRANT = 30;
const GRANT_KEY = "act-team-wallet-grant-1";

export type RunCredit = { charged: boolean; creditsLeft: number | null; note: string };

async function account(): Promise<string> {
  const { accountId } = await creemWallet.accountIds(TEAM_WALLET);
  // Same key every time: CREEM grants it once and answers the later calls from its record.
  await creem("POST", `/v1/customer-credits/accounts/${accountId}/credit`, { amount: String(GRANT), reference: GRANT_KEY, idempotency_key: GRANT_KEY }).catch(() => {});
  return accountId;
}

async function balanceOf(accountId: string): Promise<number> {
  const { data } = await creem<{ balance: string }>("GET", `/v1/customer-credits/accounts/${accountId}/balance`);
  return Number.parseInt(data.balance, 10);
}

/** Credits left in the team's wallet, or null when CREEM is not set up or does not answer. */
export async function teamCredits(): Promise<number | null> {
  if (!creemConfigured()) return null;
  try {
    return await balanceOf(await account());
  } catch {
    return null;
  }
}

/** Takes one credit for this run. The run id is the key, so a retry can never take a second one. */
export async function chargeRunCredit(runId: string): Promise<RunCredit> {
  if (!creemConfigured()) return { charged: false, creditsLeft: null, note: "CREEM is not set up here, so no credit was taken." };
  try {
    const accountId = await account();
    await creem("POST", `/v1/customer-credits/accounts/${accountId}/debit`, { amount: "1", reference: runId, idempotency_key: `act-run-${runId}` });
    const left = await balanceOf(accountId);
    return { charged: true, creditsLeft: left, note: `1 credit taken from the team's prepaid wallet in CREEM (test mode). ${left} left.` };
  } catch (e) {
    console.log(`[act] credit ${runId} error ${(e as Error).message.slice(0, 120)}`);
    return { charged: false, creditsLeft: null, note: "CREEM did not answer, so no credit was taken for this run." };
  }
}
