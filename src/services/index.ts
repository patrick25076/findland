import type { AnswerReader } from "@/contracts/answer-reader";
import type { DoorBuilder } from "@/contracts/door-builder";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";
import { creemWallet } from "@/creem/instance";
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";
import { fakes } from "@/fakes/instances";
import { BoatFormChannel } from "@/owner-channel/form/boat-channel";
import { withEmail } from "@/owner-channel/email/email-channel";
import { createRoutedChannel } from "@/owner-channel/router/routed-channel";
import { isOurs } from "@/outreach/mode";
import { gated } from "@/safe/gate";
import { guard } from "@/services/guard";
import { realStore } from "@/services/real-store";
import { realReader } from "@/services/real-reader";
import { realVoice } from "@/services/real-voice";

export type Services = {
  doorBuilder: DoorBuilder;
  wallet: WalletService;
  channel: OwnerChannel;
  reader: AnswerReader;
  store: Store;
};

type Name = keyof Services;

const SERVICES: Record<Name, { flag: string; keys: string[][]; timeoutMs: number }> = {
  doorBuilder: { flag: "USE_REAL_KEENABLE", keys: [["KEENABLE_API_KEY"]], timeoutMs: 60_000 },
  wallet: { flag: "USE_REAL_CREEM", keys: [["CREEM_TEST_API_KEY", "CREEM_WEBHOOK_SECRET"]], timeoutMs: 20_000 },
  channel: { flag: "USE_REAL_VOICE", keys: [["VOICE_AGENT_URL"]], timeoutMs: 20_000 },
  reader: { flag: "USE_REAL_READER", keys: [["ANTHROPIC_API_KEY"]], timeoutMs: 20_000 },
  store: {
    flag: "USE_REAL_STORE",
    keys: [
      ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
      ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ],
    timeoutMs: 10_000,
  },
};

const makeReal: { [N in Name]: () => Services[N] } = {
  doorBuilder: () => new KeenableDoorBuilder(),
  wallet: () => creemWallet,
  channel: realVoice,
  reader: realReader,
  store: realStore,
};

export function isReal(name: Name): boolean {
  const v = process.env[SERVICES[name].flag]?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

const g = globalThis as typeof globalThis & { __realServices?: Partial<Services> };
const real: Partial<Services> = (g.__realServices ??= {});

function pick<N extends Name>(name: N): Services[N] {
  if (!isReal(name)) return fakes[name] as Services[N];
  real[name] ??= guard(name, makeReal[name](), SERVICES[name].timeoutMs);
  return real[name] as Services[N];
}

// One channel that picks link, call or form per door and logs why. The confirm page is the link and the
// fallback. The voice call runs only when USE_REAL_VOICE is on.
function routedChannel(): OwnerChannel {
  return createRoutedChannel({
    store: pick("store"),
    link: sentAs("link", fakes.channel),
    // The hard block (src/safe/gate.ts): no call or form fill for a real business, and a call only while stage calls are on.
    call: isReal("channel") ? gated("call", sentAs("call", pick("channel"))) : undefined,
    form: gated("form", sentAs("form", new BoatFormChannel())),
  });
}

// Names the way on the result of the channel that really sent the request. The router returns that result
// as it is, also after a fallback, so the booking can record "call" only when the call was started.
function sentAs(way: "link" | "call" | "form", channel: OwnerChannel): OwnerChannel {
  return { send: async (door, booking) => ({ ...(await channel.send(door, booking)), way }) };
}

// The email is added only for the team's own demo businesses. A real business gets no email, whatever the address.
function ownerChannel(): OwnerChannel {
  const routed = routedChannel();
  const mailed = withEmail(routed);
  return { send: (door, booking) => (isOurs(door) ? mailed : routed).send(door, booking) };
}

export function getServices(): Services {
  return {
    doorBuilder: pick("doorBuilder"),
    wallet: pick("wallet"),
    channel: ownerChannel(),
    reader: pick("reader"),
    store: pick("store"),
  };
}

export type ServiceHealth = {
  service: Name;
  flag: string;
  mode: "real" | "fake";
  keyPresent: boolean;
  keyNames: string[];
  ready: boolean;
  problem?: string;
};

export function servicesHealth(): ServiceHealth[] {
  return (Object.keys(SERVICES) as Name[]).map((service) => {
    const { flag, keys } = SERVICES[service];
    const mode = isReal(service) ? "real" : "fake";
    const keyPresent = keys.some((set) => set.every((k) => Boolean(process.env[k])));
    let problem: string | undefined;
    if (mode === "real") {
      try {
        pick(service);
      } catch (err) {
        problem = (err as Error).message;
      }
      if (!problem && !keyPresent) problem = `key missing: ${keys.map((s) => s.join(" + ")).join(" or ")}`;
    }
    return { service, flag, mode, keyPresent, keyNames: keys.flat(), ready: !problem, problem };
  });
}
