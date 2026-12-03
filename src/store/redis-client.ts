import { Redis } from "@upstash/redis";

// The few Redis commands the store needs. Upstash implements them over REST; MemoryRedis fakes them.
export interface RedisClient {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  set(key: string, value: string, opts?: { nx?: boolean; exSeconds?: number }): Promise<boolean>;
  sadd(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
  rpush(key: string, value: string): Promise<void>;
  ltrim(key: string, start: number, stop: number): Promise<void>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
}

const TIMEOUT_MS = 5000;

export function redisEnv(): { url: string; token: string } | null {
  const e = process.env;
  if (e.KV_REST_API_URL && e.KV_REST_API_TOKEN) return { url: e.KV_REST_API_URL, token: e.KV_REST_API_TOKEN };
  if (e.UPSTASH_REDIS_REST_URL && e.UPSTASH_REDIS_REST_TOKEN) {
    return { url: e.UPSTASH_REDIS_REST_URL, token: e.UPSTASH_REDIS_REST_TOKEN };
  }
  return null;
}

export function upstashClient(env: { url: string; token: string }): RedisClient {
  const r = new Redis({
    url: env.url,
    token: env.token,
    automaticDeserialization: false,
    signal: () => AbortSignal.timeout(TIMEOUT_MS),
  });
  return {
    get: (key) => r.get<string>(key),
    mget: (keys) => (keys.length ? r.mget<(string | null)[]>(...keys) : Promise.resolve([])),
    async set(key, value, opts) {
      const ex = opts?.exSeconds;
      const res = opts?.nx
        ? await r.set(key, value, ex ? { nx: true, ex } : { nx: true })
        : await r.set(key, value, ex ? { ex } : undefined);
      return res === "OK";
    },
    async sadd(key, member) {
      await r.sadd(key, member);
    },
    smembers: (key) => r.smembers<string[]>(key),
    async rpush(key, value) {
      await r.rpush(key, value);
    },
    async ltrim(key, start, stop) {
      await r.ltrim(key, start, stop);
    },
    lrange: (key, start, stop) => r.lrange<string>(key, start, stop),
  };
}

// A local stand-in for the REST client, for tests and the proof script.
export class MemoryRedis implements RedisClient {
  private strings = new Map<string, { value: string; until?: number }>();
  private sets = new Map<string, Set<string>>();
  private lists = new Map<string, string[]>();

  async get(key: string) {
    const s = this.strings.get(key);
    if (!s || (s.until && s.until < Date.now())) return null;
    return s.value;
  }
  async mget(keys: string[]) {
    return Promise.all(keys.map((k) => this.get(k)));
  }
  async set(key: string, value: string, opts?: { nx?: boolean; exSeconds?: number }) {
    if (opts?.nx && (await this.get(key)) !== null) return false;
    this.strings.set(key, { value, until: opts?.exSeconds ? Date.now() + opts.exSeconds * 1000 : undefined });
    return true;
  }
  async sadd(key: string, member: string) {
    if (!this.sets.has(key)) this.sets.set(key, new Set());
    this.sets.get(key)!.add(member);
  }
  async smembers(key: string) {
    return [...(this.sets.get(key) ?? [])];
  }
  async rpush(key: string, value: string) {
    if (!this.lists.has(key)) this.lists.set(key, []);
    this.lists.get(key)!.push(value);
  }
  async ltrim(key: string, start: number, stop: number) {
    const l = this.lists.get(key) ?? [];
    this.lists.set(key, l.slice(...range(l.length, start, stop)));
  }
  async lrange(key: string, start: number, stop: number) {
    const l = this.lists.get(key) ?? [];
    return l.slice(...range(l.length, start, stop));
  }
}

function range(len: number, start: number, stop: number): [number, number] {
  const s = start < 0 ? Math.max(len + start, 0) : start;
  const e = stop < 0 ? len + stop : stop;
  return [s, e + 1];
}
