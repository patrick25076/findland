import { Keenable, type MonitorRun } from "keenable";

export type PageReading = { version: number | null; fetchedAt: string | null };
export type RunReading = PageReading & { changed: boolean; summary: string | null; items: string[] };

export interface PageWatcher {
  start(name: string, url: string): Promise<{ monitorId: string } & PageReading>;
  runNow(monitorId: string): Promise<RunReading>;
}

const CALL_TIMEOUT_MS = 15_000;
const RUN_WAIT_MS = 80_000;
const POLL_MS = 3_000;

async function timed<T>(what: string, call: () => Promise<T>, detail?: (r: T) => string): Promise<T> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  try {
    const r = await call();
    console.log(`[keenable-monitor] ${what} ${ms()}ms ok${detail ? ` ${detail(r)}` : ""}`);
    return r;
  } catch (err) {
    console.log(`[keenable-monitor] ${what} ${ms()}ms error ${(err as Error).message}`);
    throw err;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class KeenableWatcher implements PageWatcher {
  private client = new Keenable({ clientSource: "findland", timeoutMs: CALL_TIMEOUT_MS, maxRetries: 1 });

  async start(name: string, url: string) {
    const m = await timed(
      `create page monitor ${url}`,
      () =>
        this.client.monitors.create({
          type: "page",
          name,
          page: { url, watchFor: "services and their prices", sensitivity: "any" },
          idempotencyKey: `findland-watch-${name}-${url}`,
        }),
      (r) => r.id,
    );
    // Creating a page monitor starts its baseline run: wait for that one.
    const first = await this.runNow(m.id, false);
    return { monitorId: m.id, version: first.version, fetchedAt: first.fetchedAt };
  }

  private async newestRun(monitorId: string): Promise<MonitorRun> {
    const list = await timed(`runs ${monitorId}`, () => this.client.monitors.runs(monitorId, { limit: 1 }));
    if (!list.data[0]) throw new Error(`monitor ${monitorId} has no run`);
    return list.data[0];
  }

  async runNow(monitorId: string, trigger = true): Promise<RunReading> {
    let queued: MonitorRun;
    try {
      if (!trigger) throw new Error("run_in_progress");
      queued = await timed(`trigger ${monitorId}`, () => this.client.monitors.trigger(monitorId), (r) => r.status);
    } catch (err) {
      if (!/run_in_progress|409/.test((err as Error).message)) throw err;
      queued = await this.newestRun(monitorId);
    }
    const until = Date.now() + RUN_WAIT_MS;
    let run = queued;
    while (!["completed", "failed", "cancelled"].includes(run.status)) {
      if (Date.now() > until) throw new Error(`monitor run ${queued.id} not done after ${RUN_WAIT_MS / 1000}s`);
      await sleep(POLL_MS);
      run = await timed(`run ${queued.id}`, () => this.client.monitors.run(monitorId, queued.id), (r) => r.status);
    }
    if (run.status !== "completed") throw new Error(`monitor run ${run.status}: ${run.error?.message ?? ""}`);
    const ch = run.changes;
    let fetchedAt: string | null = null;
    if (ch?.version != null) {
      const versions = await timed(`versions ${monitorId}`, () => this.client.monitors.versions(monitorId, { limit: 5 }));
      fetchedAt = versions.data.find((v) => v.version === ch.version)?.fetchedAt ?? null;
    }
    return {
      changed: Boolean(ch?.changed),
      version: ch?.version ?? null,
      fetchedAt: fetchedAt ?? run.endedAt,
      summary: ch?.summary ?? null,
      items: ch?.items ?? [],
    };
  }
}

/** No key or network: every run reports the page as unchanged, version 1. */
export class FakeWatcher implements PageWatcher {
  async start(name: string) {
    return { monitorId: `fake-monitor-${name}`, version: 1, fetchedAt: new Date().toISOString() };
  }
  async runNow(): Promise<RunReading> {
    return { changed: false, version: 1, fetchedAt: new Date().toISOString(), summary: null, items: [] };
  }
}
