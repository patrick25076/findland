// boat (boat.dev) cloud machines behind one small interface. Calls checked on 3 Dec 2026, see docs/boat/FINDINGS.md.

export type RunResult = { exitCode: number; stdout: string; stderr: string };

export interface BoatMachines {
  /** Starts a machine with none of the account's secrets. It stops by itself after ttlSeconds. */
  start(opts: { label: string; idempotencyKey: string; ttlSeconds?: number }): Promise<string>;
  writeFile(id: string, path: string, content: string): Promise<void>;
  /** stdin is not kept in boat's command history, so the booking's values travel there. */
  run(id: string, command: string, opts?: { stdin?: string; timeoutSeconds?: number }): Promise<RunResult>;
  /** Starts a command that keeps running after this call returns. stdin is not kept in boat's history either. */
  runDetached(id: string, command: string, opts?: { stdin?: string }): Promise<void>;
  /** A signed-in address of the machine's desktop. Open it within 10 minutes. Anyone who has it can use the desktop. */
  liveUrl(id: string): Promise<string>;
  download(id: string, path: string): Promise<Buffer>;
  /** Sets the time left before the machine stops by itself. Throws when the machine is gone. */
  extend(id: string, ttlSeconds: number): Promise<void>;
  /** Saves the disk and removes the machine. Nothing is billed while stopped. The disk is kept at least 14 days. */
  stop(id: string): Promise<void>;
  /** Brings a stopped machine back with its disk and no account secrets. Resolves when it is ready. */
  resume(id: string, ttlSeconds: number): Promise<void>;
  /** The state of one machine: ready, stopped (the disk is saved) or gone. */
  stateOf(id: string): Promise<"ready" | "stopped" | "busy" | "gone">;
  /** Deletes the machine and its disk. Billing stops. */
  remove(id: string): Promise<void>;
  list(): Promise<{ id: string; state: string }[]>;
}

const BASE = "https://boat.dev/api/v1";

async function call(what: string, method: string, path: string, init: { body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {}) {
  const key = process.env.BOAT_API_KEY;
  if (!key) throw new Error("BOAT_API_KEY is not set");
  const t = Date.now();
  let outcome = "error";
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      outcome = `error ${res.status} ${err.code ?? ""}`;
      throw new Error(`boat ${what}: ${res.status} ${err.code ?? ""} ${err.message ?? ""}`.trim());
    }
    outcome = "ok";
    return res;
  } finally {
    console.log(`[boat] ${what} ${Date.now() - t}ms ${outcome}`);
  }
}

export const realBoat: BoatMachines = {
  async start({ label, idempotencyKey, ttlSeconds = 600 }) {
    const res = await call("start", "POST", "/sandboxes", {
      body: { type: "default", ttlSeconds, noEnv: true, labels: { findland: label } },
      headers: { "Idempotency-Key": idempotencyKey },
    });
    const id = ((await res.json()) as { sandbox: { id: string } }).sandbox.id;
    const deadline = Date.now() + 60_000;
    for (;;) {
      const s = (await (await call("state", "GET", `/sandboxes/${id}`)).json()) as { sandbox: { state: string } };
      if (["ready", "idle", "running"].includes(s.sandbox.state)) return id;
      if (s.sandbox.state === "error" || Date.now() > deadline) {
        await realBoat.remove(id).catch(() => {});
        throw new Error(`boat machine ${id} did not start (${s.sandbox.state})`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  },
  async writeFile(id, path, content) {
    await call("write file", "PUT", `/sandboxes/${id}/files`, { body: { path, content } });
  },
  async run(id, command, { stdin, timeoutSeconds = 30 } = {}) {
    const res = await call("run", "POST", `/sandboxes/${id}/commands`, {
      body: { command, stdin, timeoutSeconds },
      timeoutMs: (timeoutSeconds + 15) * 1000,
    });
    const j = (await res.json()) as Partial<RunResult>;
    return { exitCode: j.exitCode ?? -1, stdout: j.stdout ?? "", stderr: j.stderr ?? "" };
  },
  async runDetached(id, command, { stdin } = {}) {
    await call("run detached", "POST", `/sandboxes/${id}/commands`, { body: { command, stdin, detached: true } });
  },
  async liveUrl(id) {
    const res = await call("live view", "POST", `/sandboxes/${id}/desktop?theme=dark`);
    const url = ((await res.json()) as { desktopUrl: string }).desktopUrl;
    // overlay=0 hides the viewer's side panel. It goes in the query, before the token in the fragment.
    return url.replace("#", "&overlay=0#");
  },
  async download(id, path) {
    const res = await call("download", "GET", `/sandboxes/${id}/artifacts?path=${encodeURIComponent(path)}`, { timeoutMs: 60_000 });
    return Buffer.from(await res.arrayBuffer());
  },
  async stop(id) {
    await call("stop", "POST", `/sandboxes/${id}/stop`);
  },
  async resume(id, ttlSeconds) {
    await call("resume", "POST", `/sandboxes/${id}/resume`, { body: { ttlSeconds, noEnv: true } });
    const deadline = Date.now() + 90_000;
    for (;;) {
      const s = await realBoat.stateOf(id);
      if (s === "ready") return;
      if (s === "gone" || Date.now() > deadline) throw new Error(`boat machine ${id} did not come back (${s})`);
      await new Promise((r) => setTimeout(r, 500));
    }
  },
  async stateOf(id) {
    try {
      const s = ((await (await call("state", "GET", `/sandboxes/${id}`)).json()) as { sandbox: { state: string } }).sandbox.state;
      if (["ready", "idle", "running"].includes(s)) return "ready";
      if (s === "archived") return "stopped";
      return "busy";
    } catch {
      return "gone";
    }
  },
  async extend(id, ttlSeconds) {
    await call("extend", "PATCH", `/sandboxes/${id}`, { body: { ttlSeconds } });
  },
  async remove(id) {
    await call("delete", "DELETE", `/sandboxes/${id}`, { headers: { "X-Ascii-Confirm-Delete": id } });
  },
  async list() {
    const res = await call("list", "GET", "/sandboxes?limit=200");
    return ((await res.json()) as { sandboxes: { id: string; state: string }[] }).sandboxes.map(({ id, state }) => ({ id, state }));
  },
};

// 1x1 PNG, so the fake's "screenshots" open in a viewer.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

/** Fixed answers, no network. For runs when boat or the network is down. */
export function fakeBoat(): BoatMachines {
  const live = new Set<string>();
  return {
    async start() {
      const id = `bx_fake${live.size + 1}`;
      live.add(id);
      return id;
    },
    async writeFile() {},
    async run(_id, _command, opts) {
      if (!opts?.stdin) return { exitCode: 0, stdout: "", stderr: "" };
      const job = JSON.parse(opts.stdin) as { outDir: string; values: Record<string, string> };
      const out = {
        status: "done",
        submitted: true,
        planner: "fake",
        files: { before: `${job.outDir}/before.png`, after: `${job.outDir}/after.png` },
        finalUrl: "https://findland.app/demo-business/contact/received",
        receivedText: Object.values(job.values).join("\n"),
      };
      return { exitCode: 0, stdout: JSON.stringify(out), stderr: "" };
    },
    async runDetached() {},
    async liveUrl(id) {
      return `https://example.invalid/fake-live/${id}`;
    },
    async download() {
      return PIXEL;
    },
    async extend(id) {
      if (!live.has(id)) throw new Error("no such machine");
    },
    async stop() {},
    async resume() {},
    async stateOf(id) {
      return live.has(id) ? "ready" : "gone";
    },
    async remove(id) {
      live.delete(id);
    },
    async list() {
      return [...live].map((id) => ({ id, state: "ready" }));
    },
  };
}

export const getBoat = (): BoatMachines => (process.env.BOAT_API_KEY ? realBoat : fakeBoat());
