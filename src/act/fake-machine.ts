import type { ActJob, ActRemoteState } from "../../browser/boat/act-remote";
import type { BoatMachines } from "../../browser/boat/machines";

// A pretend machine for booking runs: fixed answers, no network. Used when there is no boat key, and by the
// tests. It keeps the same promise as the real script: the final button is "pressed" only by a confirm
// command with the run's token, in time, and once.

const PIXEL = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=".padEnd(400, "A"), "base64");

type Fake = { job?: ActJob; state?: ActRemoteState; cmds: unknown[] };
const g = globalThis as typeof globalThis & { __fakeAct?: Map<string, Fake> };
const all = (g.__fakeAct ??= new Map<string, Fake>());

/** What the pretend machines were told, for tests. */
export const fakeActLog = all;

export function fakeActMachines(opts: { freeTerms?: boolean } = {}): BoatMachines {
  const freeTerms = opts.freeTerms ?? true;
  return {
    async start({ label }) {
      const id = `bx_fakeact_${label}`;
      all.set(id, { cmds: [] });
      return id;
    },
    async writeFile(id, path, content) {
      const m = all.get(id);
      if (!m || !path.endsWith("cmd.json") || !m.state || !m.job) return;
      const cmd = JSON.parse(content) as { do: string; token?: string; acceptNoFreeCancellation?: boolean };
      m.cmds.push(cmd);
      const s = m.state;
      if (cmd.do === "cancel" && s.status !== "booked") Object.assign(s, { status: "cancelled", reason: "Stopped because you asked. Nothing was sent", updatedAt: Date.now() });
      if (cmd.do === "confirm" && s.status === "needs_your_yes") {
        const ok = cmd.token === m.job.confirmToken && Date.now() <= (s.yesBy ?? 0) && !s.pressed && (s.summary?.cancellation.found || cmd.acceptNoFreeCancellation === true);
        if (!ok) return;
        Object.assign(s, {
          status: "booked",
          pressed: true,
          updatedAt: Date.now(),
          confirmation: { text: "Request received (pretend browser, nothing was sent anywhere)", number: "FAKE-1001", cancelUrl: null, pageUrl: "https://findland.app/hankikoira-husky-farm/received", howToCancel: [] },
        });
        s.steps.push({ t: 9, text: `Pressed "${m.job.recipe.final.text}" after your yes` }, { t: 10, text: "Read the confirmation page" });
      }
    },
    async run(id, command) {
      const m = all.get(id);
      if (m?.state && command.includes("state.json")) return { exitCode: 0, stdout: JSON.stringify(m.state), stderr: "" };
      return { exitCode: 0, stdout: "", stderr: "" };
    },
    async runDetached(id, _command, o) {
      const m = all.get(id);
      if (!m || !o?.stdin) return;
      m.job = JSON.parse(o.stdin) as ActJob;
      const put = (t: string) => t.replace(/\{(\w+)\}/g, (a, k: string) => (k.startsWith("guest_") ? a : (m.job!.values[k] ?? a)));
      m.state = {
        status: "needs_your_yes",
        steps: [...m.job.recipe.steps.map((s, i) => ({ t: i + 1, text: put(s.say) })), { t: 8, text: "Stopped on the last page. Nothing is sent until you say yes" }],
        driveMs: 8000,
        updatedAt: Date.now(),
        yesBy: Date.now() + m.job.yesSeconds * 1000,
        summary: {
          operator: m.job.values.operator,
          tour: m.job.values.tour,
          selection: "",
          prices: "Pretend browser: no page was opened",
          total: "",
          payNow: freeTerms ? "Pay on arrival at the farm, by card or cash. No deposit." : "",
          cancellation: freeTerms ? { found: true, quotes: ["Free cancellation up to 24 hours before the start."], against: [] } : { found: false, quotes: [], against: ["This rate is non-refundable."] },
          finalButton: m.job.recipe.final.text,
          pageUrl: "https://findland.app/hankikoira-husky-farm",
        },
      };
    },
    async liveUrl(id) {
      return `https://example.invalid/fake-live/${id}`;
    },
    async download() {
      return PIXEL;
    },
    async extend(id) {
      if (!all.has(id)) throw new Error("no such machine");
    },
    async stop() {},
    async resume() {},
    async stateOf(id) {
      return all.has(id) ? "ready" : "gone";
    },
    async remove(id) {
      all.delete(id);
    },
    async list() {
      return [...all.keys()].map((id) => ({ id, state: "ready" }));
    },
  };
}
